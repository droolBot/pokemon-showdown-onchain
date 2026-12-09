import { NextResponse, type NextRequest } from 'next/server';
import { getCardById } from '@/lib/server/tcg';
import { printName } from '@/lib/market/devnetOffers';

export const runtime = 'nodejs';

/** GET /api/market/card-meta/base1-4 — Metaplex JSON for a house-printed devnet card (its on-chain `uri`). */
export async function GET(_req: NextRequest, { params }: { params: Promise<{ tcgId: string }> }) {
  const { tcgId } = await params;
  const card = await getCardById(tcgId);
  if (!card) return NextResponse.json({ error: 'unknown card' }, { status: 404 });
  return NextResponse.json(
    {
      name: printName(card),
      symbol: 'PKMN',
      description: `Devnet test print of ${card.name} (${card.set ?? 'Pokémon TCG'}${card.number ? ` #${card.number}` : ''}). Not backed by a physical card.`,
      image: card.image,
      attributes: [
        { trait_type: 'Card', value: card.name },
        ...(card.set ? [{ trait_type: 'Set', value: card.set }] : []),
        ...(card.number ? [{ trait_type: 'Number', value: card.number }] : []),
        ...(card.rarity ? [{ trait_type: 'Rarity', value: card.rarity }] : []),
        ...(card.year ? [{ trait_type: 'Year', value: card.year }] : []),
        { trait_type: 'TCG Id', value: card.id },
      ],
      properties: { category: 'image', files: [{ uri: card.image, type: 'image/png' }] },
    },
    { headers: { 'Cache-Control': 'public, max-age=86400, s-maxage=604800' } },
  );
}
