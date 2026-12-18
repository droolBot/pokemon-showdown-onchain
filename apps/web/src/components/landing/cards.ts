/**
 * Real, officially printed cards shown on the landing (scans via api.pokemontcg.io,
 * served through our /api/cardimg proxy). The last one is where the scroll ends:
 * the camera settles on its art window.
 *
 * `art` is the holo/art window in image UV (x0, y0, x1, y1; y down). Full-art
 * cards use (almost) the whole face. `focus` is the point the final zoom aims at.
 */
export type ShowCard = {
  id: string;
  name: string;
  set: string;
  year: number;
  no: string;
  rarity: string;
  type: string;
  hp: number;
  art: readonly [number, number, number, number];
  holo: number;
  focus?: readonly [number, number];
};

const FULL = [0.035, 0.025, 0.965, 0.975] as const;
const VINTAGE = [0.108, 0.115, 0.913, 0.524] as const;

export const SHOW_CARDS: readonly ShowCard[] = [
  { id: 'sv8-238', name: 'Pikachu ex', set: 'Surging Sparks', year: 2024, no: '238/191', rarity: 'Special Illustration Rare', type: 'Lightning', hp: 200, art: FULL, holo: 0.55 },
  { id: 'base1-2', name: 'Blastoise', set: 'Base Set', year: 1999, no: '2/102', rarity: 'Rare Holo', type: 'Water', hp: 100, art: VINTAGE, holo: 0.85 },
  { id: 'sv3pt5-205', name: 'Mew ex', set: 'Scarlet & Violet 151', year: 2023, no: '205/165', rarity: 'Hyper Rare', type: 'Psychic', hp: 180, art: FULL, holo: 0.7 },
  { id: 'swsh7-215', name: 'Umbreon VMAX', set: 'Evolving Skies', year: 2021, no: '215/203', rarity: 'Secret Rare', type: 'Darkness', hp: 310, art: FULL, holo: 0.55 },
  { id: 'base1-15', name: 'Venusaur', set: 'Base Set', year: 1999, no: '15/102', rarity: 'Rare Holo', type: 'Grass', hp: 100, art: VINTAGE, holo: 0.85 },
  { id: 'swsh12-186', name: 'Lugia V', set: 'Silver Tempest', year: 2022, no: '186/195', rarity: 'Ultra Rare', type: 'Colorless', hp: 220, art: FULL, holo: 0.5 },
  { id: 'sv3pt5-199', name: 'Charizard ex', set: 'Scarlet & Violet 151', year: 2023, no: '199/165', rarity: 'Special Illustration Rare', type: 'Fire', hp: 330, art: FULL, holo: 0.55 },
  { id: 'base1-10', name: 'Mewtwo', set: 'Base Set', year: 1999, no: '10/102', rarity: 'Rare Holo', type: 'Psychic', hp: 60, art: VINTAGE, holo: 0.85 },
  { id: 'swsh7-218', name: 'Rayquaza VMAX', set: 'Evolving Skies', year: 2021, no: '218/203', rarity: 'Secret Rare', type: 'Dragon', hp: 320, art: FULL, holo: 0.55 },
  { id: 'base1-4', name: 'Charizard', set: 'Base Set', year: 1999, no: '4/102', rarity: 'Rare Holo', type: 'Fire', hp: 120, art: VINTAGE, holo: 0.9, focus: [0.5, 0.31] },
];

export const cardImage = (id: string, w = 720) => {
  const cut = id.lastIndexOf('-');
  const url = `https://images.pokemontcg.io/${id.slice(0, cut)}/${id.slice(cut + 1)}_hires.png`;
  return `/api/cardimg?w=${w}&u=${encodeURIComponent(url)}`;
};
