import { NextResponse, type NextRequest } from 'next/server';
import { enforceRateLimit } from '@/lib/server/ratelimit';
import { readBoard, sv151UsdPrice, curveConstants } from '@/lib/launch/readMarkets';
import { getCandles, pushCandle } from '@/lib/launch/padStore';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** GET /api/launch/quote — the single paired asset (SV151) and its markets. */
export async function GET(req: NextRequest) {
  const limited = await enforceRateLimit(req, 'launch-quote', 30, 60_000);
  if (limited) return limited;
  const [board, usd] = await Promise.all([readBoard(), sv151UsdPrice()]);
  const curve = curveConstants();
  if (usd != null) {
    await pushCandle('quote:sv151', { t: Math.floor(Date.now() / 1000), price: usd, volume: 0 });
  }
  const candles = await getCandles('quote:sv151');
  const first = candles[0]?.price;
  const last = candles[candles.length - 1]?.price;
  const changePct = first && last ? ((last - first) / first) * 100 : null;
  return NextResponse.json({
    symbol: 'SV151',
    name: 'SV151',
    mint: curve.quoteMint,
    priceUsd: usd,
    changePct,
    spark: candles.slice(-48).map((c) => c.price),
    markets: board.markets.length,
    status: 'open',
    note: 'Every launch on this pad is quoted in SV151. There is no second quote asset.',
    configSet: curve.configSet,
  });
}
