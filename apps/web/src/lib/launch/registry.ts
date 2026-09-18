/**
 * Mechanic registry — one equal-weight page per launch↔card mechanic.
 * There is no selector and no headline mechanic: the hub lists every route,
 * and `/launch-lab/<slug>` renders that mechanic's full demo.
 *
 * URL table lives in `routes.ts` so Server Components can 404 unknown slugs
 * without importing client Demo modules.
 */
import type { MechanicModule } from './types.js';
import { MECHANIC_ROUTES } from './routes.js';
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

export {
  MECHANIC_ROUTES,
  getMechanicRoute,
  mechanicNumber,
  adjacentMechanicRoutes,
} from './routes.js';
export type { MechanicRoute } from './routes.js';

export function getMechanicBySlug(slug: string): MechanicModule | undefined {
  const route = MECHANIC_ROUTES.find((r) => r.slug === slug);
  return route ? getMechanic(route.id) : undefined;
}

export * from './types.js';
