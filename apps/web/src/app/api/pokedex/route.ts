import { NextResponse, type NextRequest } from 'next/server';
import { enforceRateLimit } from '@/lib/server/ratelimit';
import { browseCards } from '@/lib/server/tcg';

export const runtime = 'nodejs';

/**
 * GET /api/pokedex?q=&filter=&page=&pageSize= — PUBLIC, paginated TCG card
 * browse for the Pokédex page. No auth (card data is public), but rate-limited
 * to protect the upstream api.pokemontcg.io.
 */
export async function GET(req: NextRequest) {
  const limited = await enforceRateLimit(req, 'pokedex', 60, 60_000);
  if (limited) return limited;

  const sp = new URL(req.url).searchParams;
  const result = await browseCards({
    q: sp.get('q') ?? '',
    filter: sp.get('filter') ?? 'all',
    page: Number(sp.get('page') ?? '1') || 1,
    pageSize: Number(sp.get('pageSize') ?? '24') || 24,
  });
  if (result.unavailable) {
    // never let the browser cache an outage as an empty result
    return NextResponse.json(
      { error: 'The card database is not responding. Try again in a moment.' },
      { status: 502, headers: { 'Cache-Control': 'no-store' } },
    );
  }
  return NextResponse.json(result, {
    headers: {
      // Card data is public and changes rarely — let the browser skip the
      // round trip entirely on repeat visits (server keeps its Redis cache).
      'Cache-Control': 'public, max-age=1800, s-maxage=1800, stale-while-revalidate=86400',
    },
  });
}
