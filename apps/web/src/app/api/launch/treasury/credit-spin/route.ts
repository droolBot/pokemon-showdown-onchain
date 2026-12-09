import { NextResponse, type NextRequest } from 'next/server';
import { enforceRateLimit } from '@/lib/server/ratelimit';
import { requireOperator } from '@/lib/server/operator';
import { creditSpinStore, getTreasuryState, takePendingMemo } from '@/lib/server/treasuryStore';
import { fulfillSpin } from '@/lib/server/gachaFulfill';
import type { GachaPackType } from '@/lib/launch/treasury';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * POST /api/launch/treasury/credit-spin?cluster=  { user, packType? }
 *
 * Credit one gacha spin to a user (a reward mechanic drew them as the winner).
 * The spin is fulfilled by Collector Crypt: openPack (server VRF roll) → one
 * randomized real graded-card NFT is transferred to the user's wallet. Returns
 * the SpinResult (the won real card) for the winner feed.
 */
export async function POST(req: NextRequest) {
  const limited = await enforceRateLimit(req, 'treasury-credit', 30, 60_000);
  if (limited) return limited;
  const denied = requireOperator(req);
  if (denied) return denied;
  const cluster = req.nextUrl.searchParams.get('cluster') === 'devnet' ? 'devnet' : 'mainnet-beta';

  let body: { user?: string; packType?: GachaPackType };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: 'invalid JSON' }, { status: 400 });
  }
  if (!body.user) return NextResponse.json({ error: 'user (winner wallet) required' }, { status: 400 });

  const state = getTreasuryState(cluster);
  if (state.spinCredits <= 0) {
    return NextResponse.json(
      { error: 'no gacha spins available — buy spins first', state },
      { status: 404 },
    );
  }

  const packType = body.packType ?? (process.env.GACHA_PACK_TYPE as GachaPackType) ?? 'pokemon_50';
  const memo = takePendingMemo(cluster); // a loaded spin, if the treasury bought one
  const result = await fulfillSpin({ winner: body.user, packType, memo: memo ?? undefined });
  return NextResponse.json(creditSpinStore(cluster, result));
}
