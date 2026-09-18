/**
 * fractionalize — vault a graded card NFT, mint fungible fractions, launch
 * those fractions on Meteora DBC vs SV151. Equal-weight with every other
 * `/launch-lab/<slug>` mechanic (not a headline primitive).
 *
 * DBC pairs fungible↔fungible, so the NFT stays in a vault PDA. Buy the
 * fraction on the curve = buy a piece of the card. Redeem: burn the threshold
 * of fractions → release the NFT → Collector Crypt physical redemption.
 */
import { PublicKey, SystemProgram } from '@solana/web3.js';
import { buildLaunchCurve, type BuildLaunchCurveInput } from '../meteora/curve.js';
import { SV151_MINT, getQuoteMint } from '../meteora/dbc.js';
import {
  fractionalizeCard,
  canRedeem,
  rarityToCurveParams,
  type PairedCard,
  type FractionalizedCard,
} from './launchCard.js';

/** A vault holding a single card NFT 1:1 bound to a launch. */
export interface CardVault {
  vaultPda: PublicKey;
  nftMint: PublicKey;
  card: PairedCard;
  /** Whether the NFT is released (redeemed). */
  released: boolean;
}

/** The full fractionalization + DBC launch plan for one card. */
export interface FractionalLaunchPlan {
  vault: CardVault;
  fractional: FractionalizedCard;
  /** Curve params derived from the card's rarity/grade/value. */
  curve: ReturnType<typeof buildLaunchCurve>;
  /** Base leg = fractional token; quote leg = SV151. */
  baseMint: PublicKey;
  quoteMint: PublicKey;
}

/**
 * Demo sample mints (`CC-CHARIZARD-PSA10`, `FRAC-…`) are not valid base58.
 * Real wallet mints pass through; labels hash to a deterministic 32-byte key.
 */
export function pubkeyFromLabel(label: string): PublicKey {
  try {
    return new PublicKey(label);
  } catch {
    const bytes = new Uint8Array(32);
    const enc = new TextEncoder().encode(label);
    for (let i = 0; i < enc.length; i++) bytes[i % 32]! ^= enc[i] ?? 0;
    if (bytes.every((b) => b === 0)) bytes[0] = 1;
    return new PublicKey(bytes);
  }
}

/** Derive the vault PDA for a card (1:1 bound to a launch). */
export function deriveVaultPda(nftMint: PublicKey, programId: PublicKey): PublicKey {
  const [pda] = PublicKey.findProgramAddressSync(
    [Buffer.from('card_vault'), nftMint.toBuffer()],
    programId,
  );
  return pda;
}

/** Step 1–2: vault a card and fractionalize it into a fungible SPL token. */
export function vaultAndFractionalize(
  card: PairedCard,
  fractions = 1_000_000_000,
  vaultProgramId = SystemProgram.programId,
): { vault: CardVault; fractional: FractionalizedCard } {
  const nftMint = pubkeyFromLabel(card.mint);
  const vaultPda = deriveVaultPda(nftMint, vaultProgramId);
  const vault: CardVault = { vaultPda, nftMint, card, released: false };
  const fractional = fractionalizeCard(card, fractions);
  return { vault, fractional };
}

/** Step 4: build the DBC curve for launching the fractional token against SV151. */
export function buildFractionalLaunchCurve(card: PairedCard, fractions: number) {
  const params = rarityToCurveParams(card);
  const curve = buildLaunchCurve({
    totalTokenSupply: fractions,
    tokenBaseDecimal: 6,
    tokenQuoteDecimal: 6,
    initialMarketCap: params.initialMarketCap,
    migrationMarketCap: params.migrationMarketCap,
    baseFeeBps: params.baseFeeBps,
    creatorTradingFeePercentage: 50,
  });
  return curve;
}

/** The full plan: vault → fractionalize → curve (base = fractional token, quote = SV151). */
export function planFractionalLaunch(
  card: PairedCard,
  fractions: number,
  cluster: 'mainnet-beta' | 'devnet',
): FractionalLaunchPlan {
  const { vault, fractional } = vaultAndFractionalize(card, fractions);
  const curve = buildFractionalLaunchCurve(card, fractions);
  return {
    vault,
    fractional,
    curve,
    baseMint: pubkeyFromLabel(fractional.fractionalMint),
    quoteMint: getQuoteMint(cluster),
  };
}

/** Step 6: redeem — burn the threshold of fractional tokens to release the card NFT from the vault. */
export function redeemCard(
  heldFractions: number,
  plan: FractionalLaunchPlan,
): { released: boolean; nftMint: PublicKey } {
  if (!canRedeem(heldFractions, plan.fractional)) {
    return { released: false, nftMint: plan.vault.nftMint };
  }
  plan.vault.released = true;
  return { released: true, nftMint: plan.vault.nftMint };
}

/**
 * Fractional arbitrage: if the fraction trades below the card's real value,
 * buy enough fractions to redeem the more-valuable card. Returns the edge
 * (USDC) when positive, else null.
 */
export function fractionalArbitrageEdge(
  fractionPriceUsd: number,
  card: PairedCard,
  fractions: number,
): number | null {
  const costToRedeem = fractionPriceUsd * fractions;
  const edge = card.valueUsd - costToRedeem;
  return edge > 0 ? edge : null;
}

export { SV151_MINT, fractionalizeCard, canRedeem, rarityToCurveParams };
export type { PairedCard, FractionalizedCard, BuildLaunchCurveInput };
