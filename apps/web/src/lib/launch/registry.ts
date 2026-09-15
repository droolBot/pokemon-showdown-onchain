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
  cardBackedLaunch,
  cardNftHolderPerks,
  tradeToEarnFragments,
  nftPairedMemecoin,
  cardRaidRaffle,
} from '../mechanics/index.js';

export const MECHANICS: MechanicModule[] = [
  gachaFromFees,
  gachaFromHolding,
  collectorCryptDirect,
  opengachaCardPool,
  graduationPrize,
  cardBackedLaunch,
  cardNftHolderPerks,
  tradeToEarnFragments,
  nftPairedMemecoin,
  cardRaidRaffle,
];

export function getMechanic(id: string): MechanicModule | undefined {
  return MECHANICS.find((m) => m.meta.id === id);
}

export * from './types.js';
