import { NextResponse, type NextRequest } from 'next/server';
import { enforceRateLimit } from '@/lib/server/ratelimit';
import { readBoard } from '@/lib/launch/readMarkets';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** GET /api/launch/board — recent SV151 launches with price, progress, and sparks. */
export async function GET(req: NextRequest) {
  const limited = await enforceRateLimit(req, 'launch-board', 30, 60_000);
  if (limited) return limited;
  try {
    const board = await readBoard();
    return NextResponse.json(board);
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : 'board unavailable', markets: [] },
      { status: 200 },
    );
  }
}
