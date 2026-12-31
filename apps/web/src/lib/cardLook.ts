/** What a card looks like on the page: its short name and its scan. */

/**
 * "2023 Blastoise ex 151 #9" is "Blastoise ex": the on-chain name without the year, set, number and
 * grade, which are shown beside it.
 */
export function cardTitle(name: string, set?: string | null): string {
  let t = name
    .replace(/\s*#\S+\s*$/, '')
    .replace(/\b(PSA|BGS|CGC|SGC)\s*\d+(\.\d)?\b/i, '')
    .replace(/^\s*(19|20)\d\d\s+/, '')
    .trim();
  if (set && t.toLowerCase().endsWith(` ${set.toLowerCase()}`)) t = t.slice(0, -set.length).trim();
  return t || name;
}

/** Names to start a search with. */
export const TRY = ['Charizard', 'Pikachu', 'Gengar', 'Umbreon', 'Mew', 'Rayquaza'];

/** The back every card shares. */
export const CARD_BACK = 'https://tcg.pokemon.com/assets/img/global/tcg-card-back-2x.jpg';

/** A card's scan through our image proxy: light to load, and sharp at `w` pixels. */
export function scan(url: string, w: 480 | 720): string {
  if (url.startsWith('/api/cardimg?')) return `${url}&w=${w}`;
  if (!/^https?:/.test(url)) return url;
  // wallet data wraps some scans in Helius' image CDN: …/cdn-cgi/image//https://images.pokemontcg.io/…
  const real = url.slice(Math.max(0, url.lastIndexOf('https://')));
  return `/api/cardimg?w=${w}&u=${encodeURIComponent(real)}`;
}
