import { describe, it, expect } from 'vitest';
import { cheapestOffer, fitBytes, printName, printPriceLamports, splitSale, LAMPORTS, type Offer } from '../devnetOffers';

const offer = (kind: Offer['kind'], name: string, sol: number): Offer => ({ kind, ref: name + sol, name, image: null, priceLamports: sol * LAMPORTS });

describe('devnet marketplace rules', () => {
  it('prices house prints by rarity', () => {
    expect(printPriceLamports('Common')).toBe(0.01 * LAMPORTS);
    expect(printPriceLamports('Uncommon')).toBe(0.02 * LAMPORTS);
    expect(printPriceLamports('Rare')).toBe(0.04 * LAMPORTS);
    expect(printPriceLamports('Rare Holo')).toBe(0.06 * LAMPORTS);
    expect(printPriceLamports('Double Rare')).toBe(0.15 * LAMPORTS);
    expect(printPriceLamports('Rare Holo VMAX')).toBe(0.15 * LAMPORTS);
    expect(printPriceLamports('Special Illustration Rare')).toBe(0.3 * LAMPORTS);
    expect(printPriceLamports(null)).toBe(0.01 * LAMPORTS);
  });

  it('names prints so they fit on-chain (32 bytes) without breaking a character', () => {
    expect(printName({ year: '1999', name: 'Charizard', set: 'Base', number: '4' })).toBe('1999 Charizard Base #4');
    expect(printName({ year: '2026', name: 'Charizard', set: '30th Celebration: Classic Collection', number: '4' })).toBe('2026 Charizard #4');
    expect(new TextEncoder().encode(printName({ name: 'x'.repeat(40) })).length).toBe(32);
    expect(fitBytes('ééééé', 5)).toBe('éé');
  });

  it('splits a player sale 98/2 without losing a lamport', () => {
    expect(splitSale(1_000_000_001)).toEqual({ seller: 980_000_001, fee: 20_000_000 });
    const { seller, fee } = splitSale(12_345);
    expect(seller + fee).toBe(12_345);
  });

  it('buys from players before the house, cheapest of the right Pokémon', () => {
    const offers = [
      offer('print', '1999 Charizard Base #4', 0.06),
      offer('print', '2023 Charizard ex Obsidian', 0.15),
      offer('player', '2022 Charizard V Brilliant', 0.5),
      offer('player', '2022 Charizard VSTAR', 0.2),
      offer('player', '2023 Charmander 151 #4', 0.01),
    ];
    expect(cheapestOffer(offers, 'Charizard')?.ref).toBe('2022 Charizard VSTAR0.2');
    expect(cheapestOffer(offers.filter((o) => o.kind === 'print'), 'charizard')?.priceLamports).toBe(0.06 * LAMPORTS);
    expect(cheapestOffer(offers, 'Pikachu')).toBeNull();
  });
});
