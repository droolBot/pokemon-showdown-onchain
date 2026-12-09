import { NextResponse, type NextRequest } from 'next/server';
import { enforceRateLimit } from '@/lib/server/ratelimit';
import { readCoin } from '@/lib/launch/readMarkets';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type Ctx = { params: Promise<{ mint: string }> };

/** GET /api/launch/coin/[mint] — price, cap, volume, curve, trades, chart points. */
export async function GET(req: NextRequest, { params }: Ctx) {
  const { mint } = await params;
  const limited = await enforceRateLimit(req, 'launch-coin', 40, 60_000);
  if (limited) return limited;
  const coin = await readCoin(mint);
  if (!coin) return NextResponse.json({ error: 'coin not found' }, { status: 404 });
  return NextResponse.json({ coin });
}
