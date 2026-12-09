/**
 * Devnet card marketplace — pure rules shared by the server and the UI.
 *
 * Three kinds of offer:
 *  - `print`: the house mints a fresh devnet copy of any real Pokémon TCG card
 *    (api.pokemontcg.io) straight to the buyer, priced by rarity;
 *  - `player`: a card a player listed — it waits in the vault, the buyer pays
 *    the seller (minus the market fee) in the same transaction the vault hands
 *    the card over;
 *  - the older vault catalog (`/api/market/devnet-buy`) keeps working as before.
 * All test SOL, all test cards — nothing here is backed by a physical card.
 */
import { matchesTarget } from '../launch/cardReserve';

export const LAMPORTS = 1_000_000_000;
/** Market fee on player sales (2%), paid to the treasury. */
export const MARKET_FEE_BPS = 200;
export const MIN_LIST_LAMPORTS = 1_000_000; // 0.001 SOL
export const MAX_LIST_LAMPORTS = 100 * LAMPORTS;

export type OfferKind = 'print' | 'player';

export type Offer = {
  kind: OfferKind;
  /** tcg card id (print) or listing id (player). */
  ref: string;
  /** On-chain card name. */
  name: string;
  image: string | null;
  priceLamports: number;
  rarity?: string | null;
  seller?: string | null;
};

/** House-print price by rarity: commons are cheap, chase cards aren't. */
export function printPriceLamports(rarity: string | null | undefined): number {
  const r = (rarity ?? '').toLowerCase();
  if (/hyper|secret|rainbow|special illustration|gold/.test(r)) return 0.3 * LAMPORTS;
  if (/ultra|illustration|vmax|vstar|amazing|radiant|ace spec|shiny|double rare|holo (ex|gx|v)\b/.test(r)) return 0.15 * LAMPORTS;
  if (/holo/.test(r)) return 0.06 * LAMPORTS;
  if (/uncommon/.test(r)) return 0.02 * LAMPORTS;
  if (/rare/.test(r)) return 0.04 * LAMPORTS;
  return 0.01 * LAMPORTS;
}

/** Cut to `max` UTF-8 bytes without splitting a character. */
export function fitBytes(s: string, max: number): string {
  let out = '';
  for (const ch of s) {
    if (new TextEncoder().encode(out + ch).length > max) break;
    out += ch;
  }
  return out.trimEnd();
}

/** "1999 Charizard Base #4" — the Phygitals-style name the card parser understands (≤32 bytes). */
export function printName(c: { name: string; set?: string | null; number?: string | null; year?: string | null }): string {
  const num = c.number ? `#${c.number}` : null;
  const join = (...p: (string | null | undefined)[]) => p.filter(Boolean).join(' ');
  for (const n of [join(c.year, c.name, c.set, num), join(c.year, c.name, num), join(c.year, c.name)]) {
    if (new TextEncoder().encode(n).length <= 32) return n;
  }
  return fitBytes(c.name, 32);
}

/** A player sale: the seller gets price − 2%, the treasury the rest. */
export function splitSale(priceLamports: number): { seller: number; fee: number } {
  const fee = Math.floor((priceLamports * MARKET_FEE_BPS) / 10_000);
  return { seller: priceLamports - fee, fee };
}

/**
 * What a card reserve buys for `target`: the cheapest player listing of that
 * Pokémon, otherwise the cheapest house print. Player cards go first so the
 * reserve buys from real sellers whenever one has the card.
 */
export function cheapestOffer(offers: Offer[], target: string): Offer | null {
  const pick = (kind: OfferKind) => {
    let best: Offer | null = null;
    for (const o of offers) {
      if (o.kind !== kind || !matchesTarget(o.name, target)) continue;
      if (!best || o.priceLamports < best.priceLamports) best = o;
    }
    return best;
  };
  return pick('player') ?? pick('print');
}
