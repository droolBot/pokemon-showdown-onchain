/**
 * fractionalize — the CORE primitive of the /launch page.
 *
 * The launchpad IS a real-card fractionalization engine. A real graded Pokémon
 * card NFT is (1) vaulted in an escrow PDA 1:1 bound to a launch, then
 * (2) fractionalized into N fungible SPL tokens (the "fractional tokens"),
 * then (3) the fractional fungible token is launched on Meteora DBC paired
 * against SV151 (fractional token = base, SV151 = quote). This is the actual
 * "pair a card against SV151" — done via the fungible fraction, since DBC
 * pairs fungible↔fungible and can't hold the NFT itself.
 *
 * Buy the fraction on the curve = buy a piece of the card. Redeem: burning all
 * (or a configured threshold of) fractional tokens releases the card NFT
 * from the vault → physical redemption via Collector Crypt. The card's real
 * value floors the fraction (arbitrage: buy cheap fractions, redeem the
 * more-valuable card).
 *
 * Other /launch mechanics (gacha-from-fees, raid raffle, graduation prize,
 * fragments, …) are reward/secondary layers ON TOP of a fractionalized-card
 * launch. The card-collateralized and NFT-paired ideas fold into this as
 * variants (escrow-only backing vs full fractionalization).
 */
import { PublicKey } from '@solana/web3.js';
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
  vaultProgramId = new PublicKey('CardVault111111111111111111111111111111111111'),
): { vault: CardVault; fractional: FractionalizedCard } {
  const nftMint = new PublicKey(card.mint);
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
    baseMint: new PublicKey(fractional.fractionalMint),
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
