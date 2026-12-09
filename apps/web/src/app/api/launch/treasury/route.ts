import { NextResponse, type NextRequest } from 'next/server';
import { enforceRateLimit } from '@/lib/server/ratelimit';
import { requireOperator } from '@/lib/server/operator';
import {
  getTreasuryState,
  accrueTreasury,
} from '@/lib/server/treasuryStore';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * GET  /api/launch/treasury?cluster= — live treasury state (accrued SV151 fee,
 *      USDC/SOL buying power, escrowed real-card feed).
 * POST /api/launch/treasury?cluster=  { action: 'accrue', creatorFeeQuoteLamports }
 *      — accrue a creator-side fee into the treasury (indexer / demo hook).
 */
export async function GET(req: NextRequest) {
  const limited = await enforceRateLimit(req, 'treasury-state', 60, 60_000);
  if (limited) return limited;
  const cluster = req.nextUrl.searchParams.get('cluster') === 'devnet' ? 'devnet' : 'mainnet-beta';
  return NextResponse.json(getTreasuryState(cluster));
}

export async function POST(req: NextRequest) {
  const limited = await enforceRateLimit(req, 'treasury-accrue', 60, 60_000);
  if (limited) return limited;
  const denied = requireOperator(req);
  if (denied) return denied;
  const cluster = req.nextUrl.searchParams.get('cluster') === 'devnet' ? 'devnet' : 'mainnet-beta';

  let body: { action?: string; creatorFeeQuoteLamports?: string };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: 'invalid JSON' }, { status: 400 });
  }
  if (body.action !== 'accrue' || !body.creatorFeeQuoteLamports) {
    return NextResponse.json({ error: 'action=accrue + creatorFeeQuoteLamports required' }, { status: 400 });
  }
  try {
    BigInt(body.creatorFeeQuoteLamports);
  } catch {
    return NextResponse.json({ error: 'creatorFeeQuoteLamports must be an integer string' }, { status: 400 });
  }
  return NextResponse.json(accrueTreasury(cluster, body.creatorFeeQuoteLamports));
}
