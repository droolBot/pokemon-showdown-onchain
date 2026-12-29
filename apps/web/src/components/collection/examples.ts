import type { CollectionCard } from '@battler/das';
import { SHOW_CARDS } from '@/components/landing/cards';
import SHELF from '@/components/landing/try/index.json';
import type { Sheet } from './CardStage';

/**
 * The six cards of the landing's playable battle, for a visitor with no cards of their own to show. The
 * fighters are the ones that battle uses, derived the way a wallet's cards are (battle-engine/scripts/record-try.ts).
 */
export const EXAMPLES: { cards: CollectionCard[]; profiles: Record<string, Sheet> } = {
  cards: SHELF.map((s) => {
    const { year, set, no, rarity } = SHOW_CARDS.find((c) => c.id === s.id)!;
    const [setId, n] = s.id.split('-');
    return {
      assetId: s.id, cardName: `${year} ${s.name} #${no}`, cardImageUrl: `https://images.pokemontcg.io/${setId}/${n}_hires.png`,
      set, cardNumber: no, rarity, year: String(year), speciesId: s.species.toLowerCase(), playable: true,
      collectionMint: null, grade: null, gradingCompany: null,
    };
  }),
  profiles: Object.fromEntries(SHELF.map((s) => [s.id, s])),
};
