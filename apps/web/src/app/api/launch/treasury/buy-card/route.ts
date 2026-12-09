import { NextResponse, type NextRequest } from 'next/server';
import { loadServerConfig } from '@battler/server-kit';
import { enforceRateLimit } from '@/lib/server/ratelimit';
import { requireOperator } from '@/lib/server/operator';
import { addManualPrizeStore, getTreasuryState } from '@/lib/server/treasuryStore';
import { buildBuyTx } from '@/lib/server/magicEden';
import { buildTensorBuyTx } from '@/lib/server/tensor';
import type { MarketplaceListing, ManualPrize } from '@/lib/launch/treasury';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * POST /api/launch/treasury/buy-card?cluster=  { supplier: 'tensor'|'magic-eden', mint, name, priceUsd }
 *
 * OPTIONAL manual-prize path (Tensor / Magic Eden). The default reward flow is
 * Collector Crypt gacha spins (use /buy-spins + /credit-spin); this route is
 * kept only for launchpads that want to escrow a specific marketplace card NFT.
 * The actual buy tx is returned for the treasury hot wallet to sign.
 */
export async function POST(req: NextRequest) {
  const limited = await enforceRateLimit(req, 'treasury-buy-card', 10, 60_000);
  if (limited) return limited;
  const denied = requireOperator(req);
  if (denied) return denied;
  const cluster = req.nextUrl.searchParams.get('cluster') === 'devnet' ? 'devnet' : 'mainnet-beta';

  let body: MarketplaceListing;
  try {
    body = (await req.json()) as MarketplaceListing;
  } catch {
    return NextResponse.json({ error: 'invalid JSON' }, { status: 400 });
  }
  if (body.supplier !== 'tensor' && body.supplier !== 'magic-eden') {
    return NextResponse.json({ error: 'supplier must be tensor or magic-eden (default flow is gacha spins)' }, { status: 400 });
  }
  if (!body.mint) return NextResponse.json({ error: 'mint required' }, { status: 400 });

  const cfg = loadServerConfig();
  const treasuryBuyer = process.env.TREASURY_WALLET ?? cfg.treasuryWallet ?? '';
  const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

  let buyTx: { txBase64: string; versioned: boolean } | undefined;
  try {
    if (body.supplier === 'tensor') {
      const tx = await buildTensorBuyTx(body.mint, treasuryBuyer || (body.seller ?? ''));
      buyTx = { txBase64: tx.txBase64, versioned: tx.versioned };
    } else {
      const tx = await buildBuyTx(body.mint, treasuryBuyer || '11111111111111111111111111111111111');
      buyTx = { txBase64: tx.txBase64, versioned: tx.versioned };
    }
  } catch (e) {
    const code = (e as { code?: string }).code;
    const status = code === 'no_key' ? 503 : code === 'not_listed' ? 404 : 502;
    return NextResponse.json({ error: e instanceof Error ? e.message : 'buy failed', code }, { status });
  }

  const prize: ManualPrize = {
    id,
    supplier: body.supplier,
    mint: body.mint,
    name: body.name ?? `Card ${body.mint.slice(0, 6)}`,
    priceUsd: body.priceUsd,
    at: Date.now(),
  };
  const newState = addManualPrizeStore(cluster, prize);
  return NextResponse.json({ ...prize, buyTx, balanceUsd: newState.balanceUsd });
}
