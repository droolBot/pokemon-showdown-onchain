/**
 * Launch mechanic URL table — data only, safe to import from Server Components.
 * Demo modules live in `registry.ts` (client).
 * Slugs live under `/launch-lab/<slug>`; the product launch form is `/launch`.
 */
export interface MechanicRoute {
  slug: string;
  id: string;
}

export const MECHANIC_ROUTES: MechanicRoute[] = [
  { slug: 'fractionalize', id: 'fractional-card-via-token' },
  { slug: 'card-collateralized', id: 'card-collateralized-launch' },
  { slug: 'one-to-one-link', id: 'one-to-one-launch-card-link' },
  { slug: 'card-pegged-graduation', id: 'card-pegged-graduation' },
  { slug: 'rarity-scaled', id: 'card-rarity-scaled-curve' },
  { slug: 'redeemable', id: 'token-redeemable-for-card' },
  { slug: 'card-as-lp', id: 'card-as-the-lp' },
  { slug: 'sv151-card-backed', id: 'sv151-card-backed-currency' },
  { slug: 'token-types', id: 'token-types' },
  { slug: 'gacha-fees', id: 'gacha-from-fees' },
  { slug: 'gacha-holding', id: 'gacha-from-holding' },
  { slug: 'collector-crypt', id: 'collector-crypt-direct' },
  { slug: 'opengacha-pool', id: 'opengacha-card-pool' },
  { slug: 'raid-raffle', id: 'card-raid-raffle' },
  { slug: 'graduation-prize', id: 'graduation-prize' },
  { slug: 'trade-fragments', id: 'trade-to-earn-fragments' },
  { slug: 'nft-paired', id: 'nft-paired-memecoin' },
];

export function getMechanicRoute(slug: string): MechanicRoute | undefined {
  return MECHANIC_ROUTES.find((r) => r.slug === slug);
}

/** 1-based index in MECHANIC_ROUTES (globally unique hub numbering). */
export function mechanicNumber(slug: string): number {
  const i = MECHANIC_ROUTES.findIndex((r) => r.slug === slug);
  return i >= 0 ? i + 1 : 0;
}

export function adjacentMechanicRoutes(slug: string): {
  prev: MechanicRoute | null;
  next: MechanicRoute | null;
} {
  const i = MECHANIC_ROUTES.findIndex((r) => r.slug === slug);
  if (i < 0) return { prev: null, next: null };
  return {
    prev: i > 0 ? MECHANIC_ROUTES[i - 1]! : null,
    next: i < MECHANIC_ROUTES.length - 1 ? MECHANIC_ROUTES[i + 1]! : null,
  };
}
