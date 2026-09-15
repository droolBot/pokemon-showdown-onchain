/**
 * OpenGacha-style on-chain gacha pool model — escrow + VRF settlement.
 *
 * Modeled on the OpenGacha Protocol (github.com/willmexi/opengacha) and anigacha
 * (github.com/oxy-Op/anigacha): a launcher deposits real Pokémon card NFTs
 * (Collector Crypt redeemable NFTs or Phygitals cNFTs) as prizes into an escrow
 * PDA, buyers pay to pull, a Switchboard commit/reveal VRF picks a prize tier by
 * machine rarity weights, the won NFT is transferred to the buyer, and the
 * buyer chooses "keep the card or take the buyback" (sell back for USDC).
 *
 * This module is the **data model + fee split + draw logic** — the on-chain
 * program itself is out of scope (we model the escrow PDA and settlement so the
 * launchpad can wire to a deployed OpenGacha-style program or a launchpad-owned
 * escrow). Pool launch cost target: ~0.2 SOL.
 */
import { PublicKey } from '@solana/web3.js';
import { pickWeightedIndex } from './switchboard-vrf.js';

/** Prize tier for an OpenGacha pool. */
export interface GachaPrizeTier {
  label: string; // "Common", "Rare", "Holo", "Charizard"
  /** Rarity weight (relative). */
  weight: number;
  /** The card NFT escrowed for this tier (Collector Crypt mint or Phygitals assetId). */
  prizeAssetId: string;
  /** Standard of the escrowed prize. */
  standard: 'collector-crypt' | 'phygitals';
  /** Optional USDC buyback value if the winner sells back. */
  buybackUsdc?: number;
}

/** A gacha pool configuration (what the launcher deposits + the fee split). */
export interface GachaPoolConfig {
  /** Launcher / pool authority. */
  authority: PublicKey;
  /** SOL or USDC price per pull (lamports / micro-USDC). */
  pullPrice: number;
  /** Prize tiers with their escrowed card NFTs. */
  tiers: GachaPrizeTier[];
  /** Fee split (bps, must sum to 10000). */
  feeSplit: {
    /** % of pull price to the launcher. */
    launcherBps: number;
    /** % to the launchpad treasury. */
    treasuryBps: number;
    /** % to buyback reserve (funds "keep or take the buyback"). */
    buybackReserveBps: number;
  };
  /** Minimum pulls before the pool can be settled/closed. */
  minPulls: number;
}

/** Derive the escrow PDA for a gacha pool (program-agnostic seed model). */
export function deriveGachaEscrowPda(authority: PublicKey, poolSeed: string, programId: PublicKey): PublicKey {
  const [pda] = PublicKey.findProgramAddressSync(
    [Buffer.from('gacha_escrow'), authority.toBuffer(), Buffer.from(poolSeed)],
    programId,
  );
  return pda;
}

/** Validate a pool config (fee split sums to 10000, at least one tier). */
export function validateGachaPool(config: GachaPoolConfig): string | null {
  if (config.tiers.length === 0) return 'pool needs at least one prize tier';
  const total = config.feeSplit.launcherBps + config.feeSplit.treasuryBps + config.feeSplit.buybackReserveBps;
  if (total !== 10000) return `fee split must sum to 10000 bps (got ${total})`;
  if (config.pullPrice <= 0) return 'pull price must be > 0';
  return null;
}

/** Result of a VRF draw. */
export interface GachaDrawResult {
  tierIndex: number;
  tier: GachaPrizeTier;
}

/** Run the weighted draw from a revealed 32-byte Switchboard random value. */
export function drawGachaPrize(config: GachaPoolConfig, randomBytes: Uint8Array): GachaDrawResult {
  const weights = config.tiers.map((t) => t.weight);
  const idx = pickWeightedIndex(randomBytes, weights);
  return { tierIndex: idx, tier: config.tiers[idx]! };
}

/** Approximate launch cost (SOL) for an OpenGacha-style pool — target ~0.2 SOL. */
export const GACHA_POOL_LAUNCH_COST_LAMPORTS = 0.2 * 1_000_000_000;
