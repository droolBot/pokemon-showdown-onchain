import { describe, it, expect } from 'vitest';
import { cheapestMatch, matchesTarget, normalizeTarget, splitFees, type CardListing } from '../cardReserve';

const card = (cardName: string, sol: number, source = 'M2'): CardListing => ({
  tokenMint: cardName + sol, name: cardName, cardName, image: '', priceLamports: sol * 1e9, source,
});

describe('card reserve', () => {
  it('splits claimed fees 50/50 without losing a unit', () => {
    expect(splitFees(1001n)).toEqual({ reserve: 500n, platform: 501n });
    expect(splitFees(0n)).toEqual({ reserve: 0n, platform: 0n });
  });

  it('matches the Pokémon as a whole word, accent- and case-insensitive', () => {
    expect(matchesTarget('Charizard V', 'charizard')).toBe(true);
    expect(matchesTarget('Mega Charizard Y', 'Charizard')).toBe(true);
    expect(matchesTarget('Charizardite', 'Charizard')).toBe(false);
    expect(matchesTarget('Charmander', 'Char')).toBe(false);
    expect(matchesTarget('Flabébé', 'Flabebe')).toBe(true);
    expect(matchesTarget('Mr. Mime', 'Mr. Mime')).toBe(true);
  });

  it('picks the cheapest buy-now listing of the target', () => {
    const rows = [card('Charizard ex', 0.5), card('Charizard V', 0.18), card('Charizard', 0.1, 'MMM'), card('Pikachu', 0.05)];
    expect(cheapestMatch(rows, 'Charizard')?.priceLamports).toBe(0.18e9);
    expect(cheapestMatch(rows, 'Mewtwo')).toBeNull();
  });

  it('accepts real Pokémon names and rejects junk', () => {
    expect(normalizeTarget('  Charizard ')).toBe('Charizard');
    expect(normalizeTarget('Nidoran♀')).toBe('Nidoran♀');
    expect(normalizeTarget('Farfetch’d')).toBe('Farfetch’d');
    expect(normalizeTarget('<script>')).toBeNull();
    expect(normalizeTarget('x')).toBeNull();
    expect(normalizeTarget(42)).toBeNull();
  });
});

describe('swap sizing', () => {
  it('sizes the swap to cover the card with headroom, never above the reserve', async () => {
    const { sizeSwapIn } = await import('../cardReserve');
    // reserve 1000 SV151 quotes to ≥ 2.9 SOL; a 0.22 SOL buy needs ~7.74% of it (+2%)
    const sized = sizeSwapIn(1_000_000_000n, 2_900_000_000n, 220_000_000n)!;
    expect(sized).toBeGreaterThan(1_000_000_000n * 22n / 290n);
    expect(sized).toBeLessThan(1_000_000_000n * 23n / 290n);
    expect(sizeSwapIn(1_000_000_000n, 200_000_000n, 220_000_000n)).toBeNull(); // can't afford yet
    expect(sizeSwapIn(1_000_000_000n, 221_000_000n, 220_000_000n)).toBe(1_000_000_000n); // capped at reserve
    expect(sizeSwapIn(0n, 0n, 1n)).toBeNull();
  });
});
