import { NextResponse, type NextRequest } from 'next/server';
import { devnetMarket } from '@battler/repositories';
import { enforceRateLimit } from '@/lib/server/ratelimit';
import { errorResponse, searchOffers } from '@/lib/server/cardMarket';

export const runtime = 'nodejs';

/** GET /api/market/offers?q=charizard — player listings + house prints, plus the recent-sales feed. */
export async function GET(req: NextRequest) {
  const limited = await enforceRateLimit(req, 'market-offers', 60, 60_000);
  if (limited) return limited;
  try {
    const q = req.nextUrl.searchParams.get('q') ?? '';
    const [offers, sales] = await Promise.all([searchOffers(q), devnetMarket.recentSales(12).catch(() => [])]);
    return NextResponse.json({ offers, sales });
  } catch (e) {
    const { body, status } = errorResponse(e);
    return NextResponse.json(body, { status });
  }
}
