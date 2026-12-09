import { NextResponse, type NextRequest } from 'next/server';
import { enforceRateLimit } from '@/lib/server/ratelimit';
import { cheapestMatch, LAMPORTS_PER_SOL, normalizeTarget } from '@/lib/launch/cardReserve';
import { cardListings } from '@/lib/server/cardReserve';
import { proxiedCardImage } from '@/lib/server/tcg';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** GET /api/launch/reserve/preview?target=Charizard — the card a reserve would buy next. Read-only. */
export async function GET(req: NextRequest) {
  const limited = await enforceRateLimit(req, 'reserve-preview', 20, 60_000);
  if (limited) return limited;
  const target = normalizeTarget(req.nextUrl.searchParams.get('target'));
  if (!target) return NextResponse.json({ error: 'enter a Pokémon name' }, { status: 400 });
  const listings = await cardListings().catch(() => null);
  if (!listings) return NextResponse.json({ error: 'card listings are unavailable right now' }, { status: 502 });
  const card = cheapestMatch(listings, target);
  return NextResponse.json({
    target,
    scanned: listings.length,
    card: card && {
      mint: card.tokenMint,
      name: card.name,
      image: proxiedCardImage(card.image),
      priceSol: card.priceLamports / LAMPORTS_PER_SOL,
    },
  });
}
