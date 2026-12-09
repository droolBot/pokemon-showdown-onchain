import { Keypair, PublicKey } from '@solana/web3.js';
import { NextResponse, type NextRequest } from 'next/server';
import { enforceRateLimit } from '@/lib/server/ratelimit';
import { payloadHasSecret } from '@/lib/launch/guard';
import { normalizeTarget } from '@/lib/launch/cardReserve';
import { upsertLaunch } from '@/lib/launch/padStore';
import { LAUNCH_CLUSTER, launchConnection } from '@/lib/launch/readMarkets';
import { QUOTE_DECIMALS } from '@/lib/launch/cluster';
import { LAUNCHPAD_CURVE_INPUT } from '@/lib/meteora/curve';
import {
  buildServerPoolTransaction,
  getDbcClient,
  getQuoteMint,
  peekLaunchpadConfig,
} from '@/lib/meteora/dbc';
import { uiToRaw } from '@/lib/meteora/price';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const MISSING =
  'NEXT_PUBLIC_DBC_CONFIG is not set. Create the partner PoolConfig once, set NEXT_PUBLIC_DBC_CONFIG to that pubkey, and rebuild the Next app before launching. This route will not build a pool transaction until then.';

type Body = {
  name?: string;
  symbol?: string;
  description?: string;
  image?: string;
  website?: string;
  twitter?: string;
  telegram?: string;
  devBuy?: string | number;
  payer?: string;
  reserveTarget?: string;
};

function originOf(req: NextRequest): string {
  const env = process.env.WEB_ORIGIN?.trim();
  if (env) return env.replace(/\/$/, '');
  return req.nextUrl.origin;
}

function cleanUrl(value: string | undefined): string | undefined {
  const v = value?.trim();
  if (!v) return undefined;
  if (!/^https?:\/\//i.test(v)) return undefined;
  return v.slice(0, 200);
}

function parseImage(image: string | undefined): { image: string; imageMime?: string; imageB64?: string } {
  if (!image) return { image: '' };
  if (/^https?:\/\//i.test(image) && image.length < 400) return { image: image.trim() };
  const match = /^data:(image\/(?:png|jpeg|webp));base64,([a-z0-9+/=\s]+)$/i.exec(image.trim());
  if (!match) return { image: '' };
  const b64 = match[2]!.replace(/\s/g, '');
  if (b64.length > 1_200_000) {
    throw new Error('Image must be 800KB or smaller.');
  }
  return { image: 'hosted', imageMime: match[1], imageB64: b64 };
}

function minBaseOut(buyUi: number): bigint {
  const price = LAUNCHPAD_CURVE_INPUT.initialMarketCap / LAUNCHPAD_CURVE_INPUT.totalTokenSupply;
  const tokensUi = (buyUi / price) * (1 - 0.04) * 0.85;
  const raw = BigInt(Math.max(1, Math.floor(tokensUi * 1e6)));
  return raw > 0n ? raw : 1n;
}

/**
 * POST /api/launch/prepare — server builds createPool against the shared
 * PoolConfig of the pad's cluster. The mint keypair never leaves this process.
 */
export async function POST(req: NextRequest) {
  const limited = await enforceRateLimit(req, 'launch-prepare', 8, 60_000);
  if (limited) return limited;

  let body: Body;
  try {
    body = (await req.json()) as Body;
  } catch {
    return NextResponse.json({ error: 'invalid JSON' }, { status: 400 });
  }
  if (payloadHasSecret(body)) {
    return NextResponse.json({ error: 'mint secrets are not accepted' }, { status: 400 });
  }

  const config = peekLaunchpadConfig();
  if (!config) return NextResponse.json({ error: MISSING }, { status: 409 });

  const name = body.name?.trim() ?? '';
  const symbol = body.symbol?.trim().toUpperCase() ?? '';
  const description = (body.description ?? '').trim().slice(0, 500);
  if (!name || name.length > 32) {
    return NextResponse.json({ error: 'name is required (32 characters max)' }, { status: 400 });
  }
  if (!/^[A-Z0-9]{1,10}$/.test(symbol)) {
    return NextResponse.json({ error: 'ticker must be 1–10 letters or numbers' }, { status: 400 });
  }
  const reserveTarget = normalizeTarget(body.reserveTarget);
  if (!reserveTarget) {
    return NextResponse.json({ error: 'pick the Pokémon whose card this coin collects (e.g. Charizard)' }, { status: 400 });
  }
  let payer: PublicKey;
  try {
    payer = new PublicKey(body.payer ?? '');
  } catch {
    return NextResponse.json({ error: 'payer wallet is required' }, { status: 400 });
  }

  const devBuyUi = typeof body.devBuy === 'number' ? body.devBuy : Number(body.devBuy ?? 0);
  if (!Number.isFinite(devBuyUi) || devBuyUi < 0 || devBuyUi > 1_000_000) {
    return NextResponse.json({ error: 'dev buy amount is invalid' }, { status: 400 });
  }

  let imageFields: ReturnType<typeof parseImage>;
  try {
    imageFields = parseImage(body.image);
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : 'bad image' }, { status: 400 });
  }

  const baseMint = Keypair.generate();
  const mint = baseMint.publicKey.toBase58();
  const origin = originOf(req);
  const image =
    imageFields.image === 'hosted' ? `${origin}/api/launch/meta/${mint}/image` : imageFields.image;
  const uri = `${origin}/api/launch/meta/${mint}`;

  const connection = launchConnection();
  const quoteMint = getQuoteMint(LAUNCH_CLUSTER);
  try {
    const built = await buildServerPoolTransaction(getDbcClient(connection), {
      name,
      symbol,
      uri,
      payer,
      quoteMint,
      config,
      connection,
      baseMint,
      devBuyRaw: devBuyUi > 0 ? uiToRaw(String(body.devBuy ?? devBuyUi), QUOTE_DECIMALS) : 0n,
      minimumAmountOut: devBuyUi > 0 ? minBaseOut(devBuyUi) : 1n,
    });
    const tx = Buffer.from(
      built.transaction.serialize({ requireAllSignatures: false, verifySignatures: false }),
    ).toString('base64');

    await upsertLaunch({
      mint,
      pool: built.pool.toBase58(),
      config: config.toBase58(),
      name,
      symbol,
      description,
      image,
      imageMime: imageFields.imageMime,
      imageB64: imageFields.imageB64,
      website: cleanUrl(body.website),
      twitter: cleanUrl(body.twitter),
      telegram: cleanUrl(body.telegram),
      creator: payer.toBase58(),
      createdAt: new Date().toISOString(),
      devBuyUi,
      status: 'pending',
      reserveTarget,
    });

    return NextResponse.json({
      cluster: LAUNCH_CLUSTER,
      tx,
      mint,
      pool: built.pool.toBase58(),
      config: config.toBase58(),
    });
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : 'could not build pool transaction' },
      { status: 500 },
    );
  }
}
