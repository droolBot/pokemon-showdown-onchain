/**
 * Revenue engine — every stream that funds the card-purchase treasury.
 *
 * Core principle: value always flows tokens → cards. The treasury that buys real
 * Pokémon card NFTs is fed by MULTIPLE revenue streams, not just DBC trading
 * fees. Each stream is switchable/configurable and accrues USDC-equivalent
 * buying power into the same treasury. Every stream's tooltip surfaces the
 * real cards it recently bought — tangible proof that revenue → real cards.
 *
 * Streams:
 *   1. dbc-fees           — creator-side fee % on every DBC swap
 *   2. launch-fee         — flat SOL/SV151 fee to create a token (pump.fun-style)
 *   3. transfer-tax       — Token-2022 transfer-hook % on EVERY token transfer
 *   4. graduation-take    — % of migrated LP / flat fee on DBC→DAMM v2 graduation
 *   5. lp-fee-share        — partner share of ongoing DAMM v2 LP fees (long-tail)
 *   6. boost-launch       — extra SV151 for a higher curve start / featured launch
 *   7. gacha-sales        — direct pull sales (SV151/SOL); split funds cards + treasury
 *   8. treasury-yield     — reserves lent/staked (Kamino, JLP) → yield buys cards
 *   9. featured-listing   — pay to promote on the homepage / trending row
 *  10. sv151-buy-pressure — SV151 held as a balance-sheet asset (drives demand)
 */

export type RevenueStreamId =
  | 'dbc-fees'
  | 'launch-fee'
  | 'transfer-tax'
  | 'graduation-take'
  | 'lp-fee-share'
  | 'boost-launch'
  | 'gacha-sales'
  | 'treasury-yield'
  | 'featured-listing'
  | 'sv151-buy-pressure';

export interface RevenueStreamMeta {
  id: RevenueStreamId;
  name: string;
  /** Short label for the UI chip. */
  short: string;
  description: string;
  /** Whether this stream is on by default. */
  defaultEnabled: boolean;
}

export const REVENUE_STREAMS: RevenueStreamMeta[] = [
  { id: 'dbc-fees', name: 'DBC trading fees', short: 'DBC fees', description: 'Creator-side fee % on every swap → treasury.', defaultEnabled: true },
  { id: 'launch-fee', name: 'Flat launch fee', short: 'Launch fee', description: 'Flat SOL/SV151 fee to create a token (pump.fun-style, 0.02–0.1 SOL).', defaultEnabled: true },
  { id: 'transfer-tax', name: 'Token-2022 transfer tax', short: 'Transfer tax', description: 'Transfer-hook % on EVERY token transfer (OTC + secondary) → treasury.', defaultEnabled: true },
  { id: 'graduation-take', name: 'Graduation take-rate', short: 'Graduation', description: '% of migrated LP / flat fee on DBC→DAMM v2 graduation.', defaultEnabled: true },
  { id: 'lp-fee-share', name: 'Post-grad LP fee share', short: 'LP share', description: 'Partner share of ongoing DAMM v2 LP fees — the long-tail revenue.', defaultEnabled: true },
  { id: 'boost-launch', name: 'Boost / premium launch', short: 'Boost', description: 'Extra SV151 for a higher curve start / initial mcap.', defaultEnabled: false },
  { id: 'gacha-sales', name: 'Direct gacha pull sales', short: 'Pull sales', description: 'Users buy pulls with SV151/SOL; split funds cards + treasury.', defaultEnabled: true },
  { id: 'treasury-yield', name: 'Treasury yield', short: 'Yield', description: 'Reserves lent/staked (Kamino, JLP) → yield buys more cards.', defaultEnabled: true },
  { id: 'featured-listing', name: 'Featured / listing fees', short: 'Featured', description: 'Pay to promote on the homepage / trending row.', defaultEnabled: false },
  { id: 'sv151-buy-pressure', name: 'SV151 buy pressure', short: 'SV151 backed', description: 'Fees taken in SV151; launchpad holds SV151 as a balance-sheet asset.', defaultEnabled: true },
];

/** Per-stream configuration (switchable + tunable). */
export interface RevenueStreamConfig {
  enabled: boolean;
  /** Rate in bps (where applicable), e.g. transfer-tax 100 = 1%. */
  bps?: number;
  /** Flat amount in USDC equiv (where applicable), e.g. launch fee. */
  flatUsdc?: number;
  /** Estimated APY for yield-bearing reserves (treasury-yield). */
  apyPct?: number;
}

export type RevenueConfig = Record<RevenueStreamId, RevenueStreamConfig>;

export function defaultRevenueConfig(): RevenueConfig {
  return {
    'dbc-fees': { enabled: true, bps: 1000 },          // 10% of creator fee
    'launch-fee': { enabled: true, flatUsdc: 5 },     // ~0.05 SOL equiv
    'transfer-tax': { enabled: true, bps: 100 },      // 1% on every transfer
    'graduation-take': { enabled: true, bps: 100 },   // 1% of migrated LP
    'lp-fee-share': { enabled: true, bps: 2000 },    // 20% partner share
    'boost-launch': { enabled: false, flatUsdc: 50 },
    'gacha-sales': { enabled: true, bps: 5000 },      // 50% of pull price → cards
    'treasury-yield': { enabled: true, apyPct: 8 },
    'featured-listing': { enabled: false, flatUsdc: 100 },
    'sv151-buy-pressure': { enabled: true, bps: 10000 }, // 100% of SV151 fees held
  };
}

/** Live per-stream accrual + recent real cards funded by that stream. */
export interface RevenueStreamState {
  id: RevenueStreamId;
  enabled: boolean;
  /** Accrued USDC-equivalent, not yet swept to the treasury. */
  accruedUsd: number;
  /** Total USDC ever swept from this stream to the treasury. */
  sweptUsd: number;
  /** Real cards this stream recently funded (tooltip / tangible proof). */
  recentCards: { name: string; supplier: string; priceUsd: number }[];
}

export interface RevenueState {
  streams: RevenueStreamState[];
  /** Total accrued across all enabled streams (not yet swept). */
  totalAccruedUsd: number;
  /** Total ever swept to the card-purchase treasury. */
  totalSweptUsd: number;
  /** SV151 held as a balance-sheet asset (USDC equiv). */
  sv151HeldUsd: number;
  config: RevenueConfig;
}

/**
 * Pure: accrue `amountUsd` into a stream. Returns the new accrued value for
 * that stream. (The store applies it; this is the shared calc so the browser,
 * API, and devnet script agree.)
 */
export function accrueRevenue(
  stream: RevenueStreamId,
  amountUsd: number,
  config: RevenueConfig,
): { toStream: number; toTreasuryCut: number } {
  const cfg = config[stream];
  if (!cfg?.enabled) return { toStream: 0, toTreasuryCut: 0 };
  // gacha-sales splits: bps% funds cards, the rest is a treasury cut.
  if (stream === 'gacha-sales') {
    const bps = cfg.bps ?? 5000;
    return { toStream: (amountUsd * bps) / 10_000, toTreasuryCut: amountUsd - (amountUsd * bps) / 10_000 };
  }
  return { toStream: amountUsd, toTreasuryCut: 0 };
}

/* ----------------------------- browser client ----------------------------- */

/**
 * Browser-side revenue client. Talks to the same-origin
 * `/api/launch/revenue/*` routes; server-only keys never reach the browser.
 */
export const revenueBrowser = {
  async getState(cluster: 'mainnet-beta' | 'devnet' = 'mainnet-beta'): Promise<RevenueState> {
    const r = await fetch(`/api/launch/revenue?cluster=${cluster}`);
    if (!r.ok) throw new Error(`revenue state → ${r.status}`);
    return r.json();
  },
  async accrue(stream: RevenueStreamId, amountUsd: number, cluster: 'mainnet-beta' | 'devnet' = 'mainnet-beta'): Promise<RevenueState> {
    const r = await fetch(`/api/launch/revenue?cluster=${cluster}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ action: 'accrue', stream, amountUsd }),
    });
    if (!r.ok) throw new Error(`accrue → ${r.status}`);
    return r.json();
  },
  async setConfig(config: Partial<RevenueConfig>, cluster: 'mainnet-beta' | 'devnet' = 'mainnet-beta'): Promise<RevenueState> {
    const r = await fetch(`/api/launch/revenue?cluster=${cluster}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ action: 'config', config }),
    });
    if (!r.ok) throw new Error(`config → ${r.status}`);
    return r.json();
  },
  /** Sweep all accrued revenue into the card-purchase treasury (→ buys real cards). */
  async sweep(cluster: 'mainnet-beta' | 'devnet' = 'mainnet-beta'): Promise<RevenueState> {
    const r = await fetch(`/api/launch/revenue/sweep?cluster=${cluster}`, { method: 'POST' });
    if (!r.ok) throw new Error(`sweep → ${r.status}`);
    return r.json();
  },
};
