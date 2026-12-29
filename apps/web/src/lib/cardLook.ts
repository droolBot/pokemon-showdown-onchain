/** What a card looks like on the page: its short name, its scan, and the colour of its Pokémon's type. */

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

/** A card's scan through our image proxy: light to load, sharp at `w` pixels, and same-origin for the print effect. */
export function scan(url: string, w: 480 | 720): string {
  if (url.startsWith('/api/cardimg?')) return `${url}&w=${w}`;
  if (!/^https?:/.test(url)) return url;
  // wallet data wraps some scans in Helius' image CDN: …/cdn-cgi/image//https://images.pokemontcg.io/…
  const real = url.slice(Math.max(0, url.lastIndexOf('https://')));
  return `/api/cardimg?w=${w}&u=${encodeURIComponent(real)}`;
}

/** The fighter's picture (app/api/cardimg). */
export const fighterPicture = (speciesId: string) => `/api/cardimg?w=720&fighter=${encodeURIComponent(speciesId)}`;

export type Tone = readonly [hue: number, strength: number, light: number];
const NEUTRAL: Tone = [75, 0.16, 0.84];
/** Each type's colour (oklch). `light` is how light its bright version is: yellow goes muddy where red still glows. */
const TONES: Record<string, Tone> = {
  Normal: NEUTRAL, Fire: [38, 1, 0.74], Water: [250, 1, 0.77], Electric: [90, 0.84, 0.88], Grass: [145, 1, 0.79],
  Ice: [212, 0.7, 0.85], Fighting: [27, 0.9, 0.72], Poison: [316, 0.9, 0.74], Ground: [62, 0.75, 0.79],
  Flying: [268, 0.6, 0.8], Psychic: [2, 1, 0.75], Bug: [118, 0.9, 0.82], Rock: [82, 0.45, 0.79], Ghost: [300, 0.6, 0.72],
  Dragon: [281, 1, 0.74], Dark: [40, 0.22, 0.74], Steel: [236, 0.25, 0.8], Fairy: [346, 0.8, 0.8],
};
export const typeTone = (type: string | undefined): Tone => TONES[type ?? ''] ?? NEUTRAL;
