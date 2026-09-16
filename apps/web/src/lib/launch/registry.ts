/**
 * Mechanic registry — one equal-weight page per launch↔card mechanic.
 * There is no selector and no headline mechanic: the hub lists every route,
 * and `/launch/<slug>` renders that mechanic's full demo.
 */
import type { MechanicModule } from './types.js';
import {
  gachaFromFees,
  gachaFromHolding,
  collectorCryptDirect,
  opengachaCardPool,
  graduationPrize,
  tradeToEarnFragments,
  nftPairedMemecoin,
  cardRaidRaffle,
  cardCollateralizedLaunch,
  oneToOneLaunchCardLink,
  cardPeggedGraduation,
  cardRarityScaledCurve,
  tokenRedeemableForCard,
  cardAsTheLp,
  fractionalCardViaToken,
  sv151CardBackedCurrency,
  tokenTypes,
} from '../mechanics/index.js';

/**
 * Display order on the hub (grouped by `meta.category`, numbered globally
 * from MECHANIC_ROUTES). Pairing and reward mechanics are equal weight.
 * The arena loop lives on the hub as a downstream section, not a mechanic.
 */
export const MECHANICS: MechanicModule[] = [
  cardCollateralizedLaunch,
  oneToOneLaunchCardLink,
  cardPeggedGraduation,
  cardRarityScaledCurve,
  tokenRedeemableForCard,
  cardAsTheLp,
  fractionalCardViaToken,
  sv151CardBackedCurrency,
  tokenTypes,
  gachaFromFees,
  gachaFromHolding,
  collectorCryptDirect,
  opengachaCardPool,
  graduationPrize,
  tradeToEarnFragments,
  nftPairedMemecoin,
  cardRaidRaffle,
];

export function getMechanic(id: string): MechanicModule | undefined {
  return MECHANICS.find((m) => m.meta.id === id);
}

/**
 * One route per mechanic (no selector). Each mechanic gets its own page at
 * `/launch/<slug>`. The hub (`/launch`) lists these as equal-weight links.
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

export function getMechanicBySlug(slug: string): MechanicModule | undefined {
  const route = MECHANIC_ROUTES.find((r) => r.slug === slug);
  return route ? getMechanic(route.id) : undefined;
}

for (const r of MECHANIC_ROUTES) {
  if (!getMechanic(r.id)) {
    throw new Error(`MECHANIC_ROUTES points at missing mechanic id: ${r.id}`);
  }
}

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

export * from './types.js';
