import { NextResponse, type NextRequest } from 'next/server';
import { enforceRateLimit } from '@/lib/server/ratelimit';
import { requireOperator } from '@/lib/server/operator';
import { sweepRevenueStore } from '@/lib/server/revenueStore';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * POST /api/launch/revenue/sweep?cluster= — sweep all accrued revenue from every
 * enabled stream into the card-purchase treasury as buying power (→ buys
 * gacha spins → each spin = 1 random real card via VRF). Returns the updated
 * revenue state.
 */
export async function POST(req: NextRequest) {
  const limited = await enforceRateLimit(req, 'revenue-sweep', 20, 60_000);
  if (limited) return limited;
  const denied = requireOperator(req);
  if (denied) return denied;
  const cluster = req.nextUrl.searchParams.get('cluster') === 'devnet' ? 'devnet' : 'mainnet-beta';
  return NextResponse.json(sweepRevenueStore(cluster));
}
