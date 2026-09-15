/**
 * Treasury — the fee→gacha-spin engine for the SV151 launchpad.
 *
 * Core principle: value always flows tokens → cards. The treasury is fed by
 * multiple revenue streams (see revenue.ts); it converts that revenue into
 * **gacha spins**, NOT a hand-picked card inventory. Each spin is fulfilled
 * by Collector Crypt's Gacha API: generatePack (treasury funds the USDC) →
 * openPack (server VRF roll) → one randomized real graded-card NFT is
 * transferred to the winner's wallet. We never choose individual cards —
 * the only "what to buy" decision is the pack TIER (`GACHA_PACK_TYPE`).
 *
 * Reward mechanics (gacha-from-fees, holding, raffle, fragments, graduation)
 * just CREDIT a spin to a user; the spin is fulfilled by Collector Crypt,
 * which delivers a random real card to the user's wallet via provable VRF.
 *
 * Phygitals (no gacha API) and Tensor / Magic Eden marketplace NFTs are
 * OPTIONAL manual-prize paths, not the default.
 */

export type SwapTarget = 'USDC' | 'SOL';

/** Collector Crypt gacha pack tier — the only "what to buy" decision. */
export type GachaPackType = 'pokemon_50' | 'pokemon_100' | 'pokemon_250';

export type CardSupplier = 'collector-crypt' | 'magic-eden' | 'tensor';

/** A fulfilled gacha spin = one random real card delivered to a winner. */
export interface SpinResult {
  id: string;
  user: string;
  packType: GachaPackType;
  tier: string;
  cardName: string;
  supplier: CardSupplier;
  nftMint?: string;
  memo?: string;
  priceUsd: number;
  at: number;
  txSignature?: string;
}

/** Optional manual marketplace prize (Tensor / Magic Eden) — not the default. */
export interface ManualPrize {
  id: string;
  supplier: Exclude<CardSupplier, 'collector-crypt'>;
  mint: string;
  name: string;
  priceUsd: number;
  at: number;
}

export interface TreasuryConfig {
  feeAccrualBps: number;
  treasuryWallet: string;
  swapTarget: SwapTarget;
  jupiterApiBase: string;
  usdcMint: string;
  wsolMint: string;
  /** Default gacha pack tier the treasury buys with revenue. */
  gachaPackType: GachaPackType;
}

export interface TreasuryState {
  accruedQuote: string;
  swapTarget: SwapTarget;
  balanceUsd: number;
  balanceSol: number;
  /** Available gacha spins (packs bought, not yet credited). */
  spinCredits: number;
  totalSpinsBought: number;
  totalSpinsFulfilled: number;
  totalSpentUsd: number;
  /** Feed of recent fulfilled spins / winners (tangible proof). */
  recentSpins: SpinResult[];
  /** SV151 held as a balance-sheet asset (USDC equiv). */
  sv151HeldUsd: number;
  /** Optional manual marketplace prizes (Tensor / Magic Eden). */
  manualPrizes: ManualPrize[];
}

export const JUPITER_QUOTE_API = 'https://quote-api.jup.ag/v6/quote';

export const USDC_MINT: Record<'mainnet-beta' | 'devnet', string> = {
  'mainnet-beta': 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v',
  devnet: '4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU',
};
export const WSOL_MINT = 'So11111111111111111111111111111111111111112';

export const PACK_PRICE_USDC: Record<GachaPackType, number> = {
  pokemon_50: 50,
  pokemon_100: 100,
  pokemon_250: 250,
};

export function defaultTreasuryConfig(treasuryWallet: string): TreasuryConfig {
  return {
    feeAccrualBps: 8000,
    treasuryWallet,
    swapTarget: 'USDC',
    jupiterApiBase: JUPITER_QUOTE_API,
    usdcMint: USDC_MINT['mainnet-beta'],
    wsolMint: WSOL_MINT,
    gachaPackType: (process.env.GACHA_PACK_TYPE as GachaPackType) ?? 'pokemon_50',
  };
}

/** Pure: share of a creator-side fee routed to the treasury. */
export function accrueFee(
  creatorFeeQuoteLamports: string | number,
  config: TreasuryConfig,
): string {
  const amount =
    typeof creatorFeeQuoteLamports === 'string'
      ? BigInt(creatorFeeQuoteLamports)
      : BigInt(creatorFeeQuoteLamports);
  return ((amount * BigInt(config.feeAccrualBps)) / 10_000n).toString();
}

export interface JupiterQuote {
  inputMint: string;
  inAmount: string;
  outputMint: string;
  outAmount: string;
  priceImpactPct: number;
  swapTransaction?: string;
}

export async function fetchJupiterQuote(
  inputMint: string,
  outputMint: string,
  amountLamports: string,
  apiBase: string = JUPITER_QUOTE_API,
): Promise<JupiterQuote | null> {
  try {
    const r = await fetch(
      `${apiBase}?inputMint=${inputMint}&outputMint=${outputMint}&amount=${amountLamports}&slippageBps=200`,
    );
    if (!r.ok) return null;
    return (await r.json()) as JupiterQuote;
  } catch {
    return null;
  }
}

/** A marketplace card listing for the optional manual-prize path. */
export interface MarketplaceListing {
  supplier: Exclude<CardSupplier, 'collector-crypt'>;
  mint: string;
  name: string;
  priceUsd: number;
  seller?: string;
}

/* ----------------------------- browser client ----------------------------- */

export const treasuryBrowser = {
  async getState(cluster: 'mainnet-beta' | 'devnet' = 'mainnet-beta'): Promise<TreasuryState> {
    const r = await fetch(`/api/launch/treasury?cluster=${cluster}`);
    if (!r.ok) throw new Error(`treasury state → ${r.status}`);
    return r.json();
  },
  async accrue(creatorFeeQuoteLamports: string, cluster: 'mainnet-beta' | 'devnet' = 'mainnet-beta'): Promise<TreasuryState> {
    const r = await fetch(`/api/launch/treasury?cluster=${cluster}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ action: 'accrue', creatorFeeQuoteLamports }),
    });
    if (!r.ok) throw new Error(`accrue → ${r.status}`);
    return r.json();
  },
  async swap(cluster: 'mainnet-beta' | 'devnet' = 'mainnet-beta'): Promise<TreasuryState> {
    const r = await fetch(`/api/launch/treasury/swap?cluster=${cluster}`, { method: 'POST' });
    if (!r.ok) throw new Error(`swap → ${r.status}`);
    return r.json();
  },
  /** Buy gacha spins (packs) with the treasury's buying power. Each spin = 1 random real card. */
  async buySpins(packType: GachaPackType, count: number, cluster: 'mainnet-beta' | 'devnet' = 'mainnet-beta'): Promise<TreasuryState> {
    const r = await fetch(`/api/launch/treasury/buy-spins?cluster=${cluster}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ packType, count }),
    });
    if (!r.ok) throw new Error(`buy-spins → ${await r.text()}`);
    return r.json();
  },
  /** Credit one gacha spin to a user; fulfilled by Collector Crypt (VRF → real card to user). */
  async creditSpin(user: string, cluster: 'mainnet-beta' | 'devnet' = 'mainnet-beta'): Promise<SpinResult> {
    const r = await fetch(`/api/launch/treasury/credit-spin?cluster=${cluster}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ user }),
    });
    if (!r.ok) throw new Error(`credit-spin → ${await r.text()}`);
    return r.json();
  },
  /** Optional manual marketplace prize (Tensor / Magic Eden) — not the default. */
  async buyMarketplaceCard(listing: MarketplaceListing, cluster: 'mainnet-beta' | 'devnet' = 'mainnet-beta'): Promise<ManualPrize> {
    const r = await fetch(`/api/launch/treasury/buy-card?cluster=${cluster}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(listing),
    });
    if (!r.ok) throw new Error(`buy-card → ${await r.text()}`);
    return r.json();
  },
};
