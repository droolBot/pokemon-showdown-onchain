/**
 * launchCard — shared glue for launch↔card pairing mechanics.
 *
 * Every mechanic on `/launch-lab` is equal weight. This module holds the shared
 * card shape and helpers used by several pairing pages:
 *   - paired-card shape (grade, rarity, value, optional TCG image),
 *   - rarity-scaled curve parameters (a PSA 10 Charizard launch has different
 *     economics than a PSA 5),
 *   - card-pegged graduation (the migration threshold is denominated in
 *     "card-buy terms" — graduation = the real card is acquired),
 *   - redemption bond (holding N tokens redeems for the real card),
 *   - the SV151 vault (SV151 as a card-backed currency).
 */
import { buildLaunchCurve, type BuildLaunchCurveInput } from '../meteora/curve.js';

/** A real Pokémon card paired to a launch. */
export interface PairedCard {
  /** NFT mint (Collector Crypt / Phygitals / Tensor / Magic Eden). */
  mint: string;
  name: string;
  /** Grading company + grade, e.g. "PSA 10". */
  grade: string;
  /** Numeric grade (0–10) for rarity-scaled curve params. */
  psaGrade: number;
  /** Rarity label from the marketplace/CC. */
  rarity: string;
  /** Real-world value in USDC. */
  valueUsd: number;
  supplier: 'collector-crypt' | 'phygitals' | 'tensor' | 'magic-eden';
  /** DAS assetId (for cNFTs) when in the launcher's wallet. */
  assetId?: string;
  /** Official Pokémon TCG image (images.pokemontcg.io) when showing a picker. */
  image?: string;
}

export type PairingMode =
  | 'collateralized' // 1: card backs the launch
  | 'linked' // 2: 1:1 on-chain link (token ↔ card mint)
  | 'pegged' // 3: graduation = card purchase
  | 'rarity-scaled' // 4: curve params from card rarity
  | 'redeemable' // 5: N tokens redeem for the card
  | 'card-lp' // 6: card is part of the LP
  | 'fractional' // 7: launch = fractionalize a vaulted card
  | 'sv151-vault'; // 8: SV151 backed by a vault of cards

/** Curve parameters derived from the paired card's rarity/grade/value. */
export function rarityToCurveParams(card: PairedCard): Pick<
  BuildLaunchCurveInput,
  'initialMarketCap' | 'migrationMarketCap' | 'baseFeeBps'
> {
  // Higher grade + higher value → higher initial mcap, higher graduation mcap, lower fee (premium launch).
  const value = Math.max(1, card.valueUsd);
  const gradeBoost = 1 + card.psaGrade / 10; // 1.0 .. 2.0
  return {
    initialMarketCap: Math.round(value * 0.1 * gradeBoost),
    migrationMarketCap: Math.round(value * gradeBoost),
    baseFeeBps: card.psaGrade >= 9 ? 100 : card.psaGrade >= 7 ? 150 : 250,
  };
}

/** Card-pegged graduation: the migration quote threshold in "card-buy terms". */
export function cardPeggedGraduationThresholdUsd(card: PairedCard): number {
  // Graduate when enough SV151 has been raised to BUY the target card (its value).
  return Math.max(1, card.valueUsd);
}

/** Redemption bond: how many tokens (UI units) redeem for the real card. */
export function redemptionBondTokens(card: PairedCard, tokenSupply = 1_000_000_000): number {
  // The card's value, expressed as a fraction of the supply, redeemable at a premium.
  const redeemableFraction = 0.05; // 5% of supply redeems the card
  return Math.max(1, Math.round(tokenSupply * redeemableFraction));
}

/** Build the full DBC curve for a card-rarity-scaled launch. */
export function buildCardScaledCurve(card: PairedCard, supply = 1_000_000_000) {
  const params = rarityToCurveParams(card);
  return buildLaunchCurve({
    totalTokenSupply: supply,
    tokenBaseDecimal: 6,
    tokenQuoteDecimal: 6,
    initialMarketCap: params.initialMarketCap,
    migrationMarketCap: params.migrationMarketCap,
    baseFeeBps: params.baseFeeBps,
    creatorTradingFeePercentage: 50,
  });
}

/** SV151 vault — SV151 as a card-backed currency. */
export interface Sv151Vault {
  /** Cards held in the SV151 backing vault (assetIds / mints). */
  cards: { mint: string; name: string; valueUsd: number }[];
  /** Total USDC value of vaulted cards. */
  vaultValueUsd: number;
  /** SV151 supply (UI units). */
  sv151Supply: number;
}

/**Backing ratio = vault value / SV151 market cap. >1 = over-backed. */
export function sv151BackingRatio(vault: Sv151Vault, sv151McapUsd: number): number {
  if (sv151McapUsd <= 0) return 0;
  return vault.vaultValueUsd / sv151McapUsd;
}

/* --------------------------------------------------------------------------
 * Fractionalization — the ONLY way to truly "pair a card against SV151" on a
 * Meteora DBC bonding curve.
 *
 * DBC pairs fungible↔fungible (base token ↔ SV151 quote). An NFT is non-fungible
 * and CANNOT be a pool leg. So a real graded card NFT is (1) vaulted, then
 * (2) fractionalized into a FUNGIBLE SPL token (1 NFT → N fractional tokens via a
 * fractionalization program). The FRACTIONAL fungible token is launched on DBC
 * paired against SV151 — it is the base leg. The NFT stays in the vault;
 * redeeming ALL fractions returns the card. The NFT is never in the pool.
 * -------------------------------------------------------------------------- */

/** A vaulted card fractionalized into a fungible SPL token. */
export interface FractionalizedCard {
  /** The vaulted NFT mint (stays in the vault, never in a pool). */
  nftMint: string;
  /** The fungible fractional SPL token mint — this IS the DBC base leg. */
  fractionalMint: string;
  /** Fractions (fungible token supply). */
  fractions: number;
  /** Fractions needed to redeem the card (usually = full supply). */
  redeemThreshold: number;
  /** Vault PDA holding the NFT. */
  vaultPda: string;
}

/** Fractionalize a vaulted card into a fungible SPL token (the DBC base leg). */
export function fractionalizeCard(card: PairedCard, fractions = 1_000_000_000): FractionalizedCard {
  return {
    nftMint: card.mint,
    fractionalMint: `FRAC-${card.mint.slice(-8)}`,
    fractions,
    redeemThreshold: fractions, // redeeming all fractions returns the card
    vaultPda: `vault-${card.mint.slice(-6)}`,
  };
}

/** Whether a holder can redeem the card (must hold the full redeem threshold). */
export function canRedeem(heldFractions: number, frac: FractionalizedCard): boolean {
  return heldFractions >= frac.redeemThreshold;
}

/** Official Pokémon TCG images (not placeholders) for demo card pickers. */
export const TCG_IMG = {
  charizard: 'https://images.pokemontcg.io/base1/4_hires.png',
  blastoise: 'https://images.pokemontcg.io/base1/2_hires.png',
  pikachu: 'https://images.pokemontcg.io/base1/58_hires.png',
} as const;

/** Demo graded cards used across pairing mechanic UIs. */
export const DEMO_GRADED_CARDS: PairedCard[] = [
  {
    mint: 'CC-CHARIZARD-PSA10',
    name: 'Charizard',
    grade: 'PSA 10',
    psaGrade: 10,
    rarity: 'Ultra Rare',
    valueUsd: 12000,
    supplier: 'collector-crypt',
    image: TCG_IMG.charizard,
  },
  {
    mint: 'PHY-BLASTOISE-PSA8',
    name: 'Blastoise',
    grade: 'PSA 8',
    psaGrade: 8,
    rarity: 'Rare',
    valueUsd: 1800,
    supplier: 'phygitals',
    image: TCG_IMG.blastoise,
  },
  {
    mint: 'CC-PIKACHU-PSA9',
    name: 'Pikachu',
    grade: 'PSA 9',
    psaGrade: 9,
    rarity: 'Holo Rare',
    valueUsd: 3500,
    supplier: 'collector-crypt',
    image: TCG_IMG.pikachu,
  },
];
