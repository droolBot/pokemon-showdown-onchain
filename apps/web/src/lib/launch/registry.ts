/**
 * Mechanic registry — the single source of truth for the 10 switchable
 * card-NFT mechanics on the `/launch` page. `MechanicSelector` reads this;
 * each mechanic is self-contained in its own file and independently demoable.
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
 * The registry is ordered: CORE launch↔card pairing mechanics first
 * (the headline innovation), then the reward mechanics that draw from the
 * treasury's gacha spins. The arena loop is a small downstream section on
 * the page (see BattleLoopPanel), not a mechanic here.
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

export * from './types.js';
