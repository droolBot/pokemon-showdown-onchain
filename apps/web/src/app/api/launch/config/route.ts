import { timingSafeEqual } from 'node:crypto';
import { Connection } from '@solana/web3.js';
import { NextResponse, type NextRequest } from 'next/server';
import { loadServerConfig } from '@battler/server-kit';
import { keypairFromSecret } from '@battler/settlement';
import { enforceRateLimit } from '@/lib/server/ratelimit';
import { buildLaunchpadConfigParameters } from '@/lib/meteora/curve';
import {
  buildCreateLaunchpadConfigTransaction,
  getDbcClient,
  getLaunchpadFeeClaimer,
  getLaunchpadTreasuryWallet,
  getQuoteMint,
  launchpadConfigAccountExists,
  peekLaunchpadConfig,
} from '@/lib/meteora/dbc';
import { LAUNCH_CLUSTER } from '@/lib/launch/cluster';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const PUBLIC_FALLBACK: Record<'mainnet' | 'devnet', string> = {
  mainnet: 'https://api.mainnet-beta.solana.com',
  devnet: 'https://api.devnet.solana.com',
};

function secretsMatch(provided: string, expected: string): boolean {
  const a = Buffer.from(provided);
  const b = Buffer.from(expected);
  const n = Math.max(a.length, b.length, 1);
  const pa = Buffer.alloc(n);
  const pb = Buffer.alloc(n);
  a.copy(pa);
  b.copy(pb);
  return timingSafeEqual(pa, pb) && a.length === b.length;
}

function clusterFrom(req: NextRequest, bodyCluster?: string): 'mainnet-beta' | 'devnet' {
  const raw = bodyCluster ?? req.nextUrl.searchParams.get('cluster') ?? LAUNCH_CLUSTER;
  return raw === 'devnet' ? 'devnet' : 'mainnet-beta';
}

function rpcFor(cluster: 'mainnet-beta' | 'devnet'): string {
  try {
    const cfg = loadServerConfig();
    const url = cluster === 'devnet' ? cfg.heliusDevnetRpcUrl : cfg.heliusRpcUrl;
    if (url) return url;
  } catch {
    /* fall through to env / public RPC */
  }
  const fromEnv =
    cluster === 'devnet'
      ? process.env.HELIUS_DEVNET_RPC_URL || process.env.NEXT_PUBLIC_RPC
      : process.env.HELIUS_RPC_URL || process.env.NEXT_PUBLIC_RPC;
  return fromEnv || (cluster === 'devnet' ? PUBLIC_FALLBACK.devnet : PUBLIC_FALLBACK.mainnet);
}

/**
 * POST /api/launch/config — one-time partner `createConfig`.
 *
 * Auth: `LAUNCHPAD_ADMIN_SECRET` via `x-launchpad-admin-secret` header or `{ secret }` body.
 * Signer: `LAUNCHPAD_AUTHORITY` (base58 or JSON byte array) — never returned.
 * Idempotent: if `NEXT_PUBLIC_DBC_CONFIG` already exists on-chain, return `{ config }`.
 */
export async function POST(req: NextRequest) {
  const limited = await enforceRateLimit(req, 'launch-config', 5, 60_000);
  if (limited) return limited;

  const expected = process.env.LAUNCHPAD_ADMIN_SECRET?.trim();
  if (!expected) {
    return NextResponse.json({ error: 'LAUNCHPAD_ADMIN_SECRET is not configured' }, { status: 503 });
  }

  let body: { secret?: string; cluster?: string } = {};
  try {
    body = (await req.json()) as typeof body;
  } catch {
    body = {};
  }

  const provided =
    req.headers.get('x-launchpad-admin-secret')?.trim() ||
    req.headers.get('authorization')?.replace(/^Bearer\s+/i, '').trim() ||
    body.secret?.trim() ||
    '';

  if (!secretsMatch(provided, expected)) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  }

  const cluster = clusterFrom(req, body.cluster);
  const connection = new Connection(rpcFor(cluster), 'confirmed');
  const existing = peekLaunchpadConfig(cluster);
  if (existing && (await launchpadConfigAccountExists(connection, existing))) {
    return NextResponse.json({ config: existing.toBase58(), existing: true });
  }

  const authoritySecret = process.env.LAUNCHPAD_AUTHORITY?.trim();
  if (!authoritySecret) {
    return NextResponse.json({ error: 'LAUNCHPAD_AUTHORITY is not configured' }, { status: 503 });
  }

  let authority: ReturnType<typeof keypairFromSecret>;
  try {
    authority = keypairFromSecret(authoritySecret);
  } catch {
    return NextResponse.json({ error: 'LAUNCHPAD_AUTHORITY is invalid' }, { status: 500 });
  }

  const quoteMint = getQuoteMint(cluster);
  const treasury = getLaunchpadTreasuryWallet();
  const client = getDbcClient(connection);

  try {
    const { transaction, config } = await buildCreateLaunchpadConfigTransaction(client, {
      payer: authority.publicKey,
      quoteMint,
      connection,
      configParameters: buildLaunchpadConfigParameters(cluster),
      feeClaimer: getLaunchpadFeeClaimer(cluster),
      leftoverReceiver: treasury,
    });
    transaction.partialSign(authority);
    const raw = transaction.serialize();
    const sig = await connection.sendRawTransaction(raw, { skipPreflight: false });
    await connection.confirmTransaction(
      {
        signature: sig,
        blockhash: transaction.recentBlockhash!,
        lastValidBlockHeight: transaction.lastValidBlockHeight!,
      },
      'confirmed',
    );
    return NextResponse.json({
      config: config.toBase58(),
      signature: sig,
      feeClaimer: getLaunchpadFeeClaimer(cluster).toBase58(),
      quoteMint: quoteMint.toBase58(),
    });
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : 'createConfig failed' },
      { status: 500 },
    );
  }
}
