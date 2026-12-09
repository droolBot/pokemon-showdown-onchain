import { NextResponse, type NextRequest } from 'next/server';
import { enforceRateLimit } from '@/lib/server/ratelimit';
import { requireOperator } from '@/lib/server/operator';
import { buySpinsStore, getTreasuryState } from '@/lib/server/treasuryStore';
import { buyGachaPack } from '@/lib/server/gachaFulfill';
import type { GachaPackType } from '@/lib/launch/treasury';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * POST /api/launch/treasury/buy-spins?cluster=  { packType, count }
 *
 * Convert the treasury's buying power into gacha spins (Collector Crypt packs).
 * Each spin = one randomized real graded-card NFT delivered later via VRF.
 * The only "what to buy" decision is the pack TIER. We never pick individual cards.
 */
export async function POST(req: NextRequest) {
  const limited = await enforceRateLimit(req, 'treasury-buy-spins', 10, 60_000);
  if (limited) return limited;
  const denied = requireOperator(req);
  if (denied) return denied;
  const cluster = req.nextUrl.searchParams.get('cluster') === 'devnet' ? 'devnet' : 'mainnet-beta';

  let body: { packType?: GachaPackType; count?: number };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: 'invalid JSON' }, { status: 400 });
  }
  const packType = body.packType ?? (process.env.GACHA_PACK_TYPE as GachaPackType) ?? 'pokemon_50';
  // Each spin is a paid pack — cap per request so one call can't loop thousands.
  const count = Math.min(20, Math.max(1, Math.floor(Number(body.count) || 1)));

  const state = getTreasuryState(cluster);
  const treasuryWallet = process.env.TREASURY_WALLET ?? '';

  // Buy each pack via Collector Crypt (server-side x-api-key); collect memos.
  const memos: (string | null)[] = [];
  for (let i = 0; i < count; i++) {
    try {
      const { memo } = await buyGachaPack(packType, treasuryWallet);
      memos.push(memo);
    } catch {
      memos.push(null); // demo path: still credit a spin
    }
  }

  try {
    return NextResponse.json(buySpinsStore(cluster, packType, count, memos));
  } catch (e) {
    const code = (e as { code?: string }).code;
    return NextResponse.json(
      { ...state, error: e instanceof Error ? e.message : 'buy-spins failed', code },
      { status: code === 'insufficient_funds' ? 400 : 502 },
    );
  }
}
