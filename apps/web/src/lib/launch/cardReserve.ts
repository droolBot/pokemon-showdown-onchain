/**
 * Card reserve — the launchpad's token model.
 *
 * A coin is a normal token themed on a Pokémon (e.g. "I'd rather die Charizard").
 * Half of the trading fees the pad earns from that coin go to the coin's reserve;
 * once the reserve can afford it, the server buys the cheapest graded card of the
 * chosen Pokémon listed on Magic Eden (Collector Crypt) and keeps it locked in
 * the reserve wallet. The other half goes to the platform treasury.
 *
 * Pure + shared (browser and server). The on-chain loop is lib/server/cardReserve.ts.
 */

/** Share of each coin's claimed fees that funds its card reserve (rest → platform). */
export const RESERVE_FEE_BPS = 5000;
/** Extra SOL kept on top of a card's price for token-account rent + tx fees. */
export const BUY_BUFFER_LAMPORTS = 20_000_000;
export const LAMPORTS_PER_SOL = 1_000_000_000;

export type ReserveCard = {
  mint: string;
  name: string;
  image: string;
  priceLamports: number;
  signature: string;
  at: string;
};

export type ReserveState = {
  /** Quote token (raw) credited to this coin's reserve and not spent yet: SOL lamports on devnet, SV151 (6 decimals) on mainnet. */
  reserveRaw: string;
  /** Quote token (raw) of this coin's fees sent to the platform treasury, all-time. */
  platformRaw: string;
  /** SOL already swapped for a card buy that has not landed yet. */
  solLamports: number;
  cards: ReserveCard[];
  lastRunAt?: string;
  lastNote?: string;
};

export function emptyReserve(): ReserveState {
  return { reserveRaw: '0', platformRaw: '0', solLamports: 0, cards: [] };
}

export function splitFees(claimedRaw: bigint): { reserve: bigint; platform: bigint } {
  const reserve = (claimedRaw * BigInt(RESERVE_FEE_BPS)) / 10_000n;
  return { reserve, platform: claimedRaw - reserve };
}

/** Pokémon name the creator typed → cleaned target, or null if it isn't a plausible name. */
export function normalizeTarget(input: unknown): string | null {
  if (typeof input !== 'string') return null;
  const v = input.normalize('NFC').replace(/\s+/g, ' ').trim();
  if (v.length < 2 || v.length > 24) return null;
  return /^[\p{L}\p{N} .'’:♀♂-]+$/u.test(v) ? v : null;
}

const fold = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

/** "Charizard" matches "Charizard V", "Mega Charizard Y" — not "Charizardite" or "Char". */
export function matchesTarget(cardName: string, target: string): boolean {
  const t = fold(target).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(^|[^\\p{L}\\p{N}])${t}($|[^\\p{L}\\p{N}])`, 'u').test(fold(cardName));
}

/**
 * SV151 to swap so the guaranteed SOL out covers `needLamports`, sized from a
 * quote of the whole reserve (Jupiter has no exact-out route for SV151).
 * Null when even the whole reserve falls short. 2% headroom for price impact.
 */
export function sizeSwapIn(reserveRaw: bigint, fullMinOutLamports: bigint, needLamports: bigint): bigint | null {
  if (reserveRaw <= 0n || fullMinOutLamports < needLamports) return null;
  const sized = (reserveRaw * needLamports * 102n + fullMinOutLamports * 100n - 1n) / (fullMinOutLamports * 100n);
  return sized < reserveRaw ? sized : reserveRaw;
}

export type CardListing = {
  tokenMint: string;
  /** Full listing title, e.g. "2020 #SWSH050 Charizard V CGC 8.5 …". */
  name: string;
  /** The card's own name trait, e.g. "Charizard V". */
  cardName: string;
  image: string;
  priceLamports: number;
  /** Magic Eden listing kind — only 'M2' (auction house) works with buy_now. */
  source: string;
};

/** Cheapest buy-now-able listing of the target Pokémon (input need not be sorted). */
export function cheapestMatch(listings: CardListing[], target: string): CardListing | null {
  let best: CardListing | null = null;
  for (const l of listings) {
    if (l.source !== 'M2' || !matchesTarget(l.cardName, target)) continue;
    if (!best || l.priceLamports < best.priceLamports) best = l;
  }
  return best;
}
