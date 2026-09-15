/**
 * launchCard — the launch↔card pairing core.
 *
 * The CORE innovation of the /launch page is the mechanical connection between a
 * memecoin launch (against SV151) and a REAL Pokémon card: a launch is
 * collateralized by / linked to / pegged to / fractionalizes a real graded
 * card NFT. This module is the shared glue the 8 core pairing mechanics use:
 *   - paired-card shape (grade, rarity, value),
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
