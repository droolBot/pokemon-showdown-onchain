import { NextResponse, type NextRequest } from 'next/server';
import { enforceRateLimit } from '@/lib/server/ratelimit';
import { LAMPORTS_PER_SOL, normalizeTarget } from '@/lib/launch/cardReserve';
import { nextCardFor } from '@/lib/server/cardReserve';
import { proxiedCardImage } from '@/lib/server/tcg';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** GET /api/launch/reserve/preview?target=Charizard — the card a reserve would buy next. Read-only. */
export async function GET(req: NextRequest) {
  const limited = await enforceRateLimit(req, 'reserve-preview', 20, 60_000);
  if (limited) return limited;
  const target = normalizeTarget(req.nextUrl.searchParams.get('target'));
  if (!target) return NextResponse.json({ error: 'enter a Pokémon name' }, { status: 400 });
  const card = await nextCardFor(target).catch(() => undefined);
  if (card === undefined) return NextResponse.json({ error: 'card listings are unavailable right now' }, { status: 502 });
  return NextResponse.json({
    target,
    card: card && {
      kind: card.source,
      mint: card.tokenMint,
      name: card.name,
      image: proxiedCardImage(card.image),
      priceSol: card.priceLamports / LAMPORTS_PER_SOL,
    },
  });
}
