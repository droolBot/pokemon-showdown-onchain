/** A real card scan (api.pokemontcg.io), served through our /api/cardimg proxy. */
export const cardImage = (id: string, w = 720) => {
  const cut = id.lastIndexOf('-');
  const url = `https://images.pokemontcg.io/${id.slice(0, cut)}/${id.slice(cut + 1)}_hires.png`;
  return `/api/cardimg?w=${w}&u=${encodeURIComponent(url)}`;
};
