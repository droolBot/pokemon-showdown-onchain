/**
 * Meteora DBC curve helpers — safe defaults for an SV151-quoted launch.
 *
 * `buildCurveWithMarketCap` (from the DBC SDK) computes the full `ConfigParameters`
 * (sqrtStartPrice, migrationQuoteThreshold, curve points, fee/migration/liquidity
 * fields) from a small, human-friendly input: token supply, decimals, an initial
 * market cap and a graduation market cap, both expressed in *quote* terms (SV151).
 *
 * Everything here is pure data — no wallet, no network — so it can run in the
 * browser, in an API route, or in the headless devnet test script.
 */
import {
  buildCurveWithMarketCap,
  type BuildCurveWithMarketCapParams,
  type ConfigParameters,
  ActivationType,
  CollectFeeMode,
  MigrationFeeOption,
  MigrationOption,
  TokenType,
  TokenAuthorityOption,
  BaseFeeMode,
  type BaseFeeParams,
} from '@meteora-ag/dynamic-bonding-curve-sdk';
import { LAUNCH_CLUSTER, type LaunchCluster } from '../launch/cluster';

/** Input shape for the safe-defaults curve builder (all amounts in UI units). */
export interface BuildLaunchCurveInput {
  /** Base token total supply (UI units, e.g. 1_000_000_000). */
  totalTokenSupply: number;
  /** Base token decimals (6/9). */
  tokenBaseDecimal: 6 | 7 | 8 | 9;
  /** Quote (SV151) decimals. SV151 is a 6-decimal SPL token. */
  tokenQuoteDecimal: 6 | 7 | 8 | 9;
  /** Tokens left over post-migration (UI units). */
  leftover?: number;
  /** Initial market cap, in quote (SV151) UI units. */
  initialMarketCap: number;
  /** Graduation market cap, in quote (SV151) UI units. */
  migrationMarketCap: number;
  /** Partner-locked liquidity % (partner + creator must sum to 100). */
  partnerLiquidityPercentage?: number;
  partnerPermanentLockedLiquidityPercentage?: number;
  creatorLiquidityPercentage?: number;
  creatorPermanentLockedLiquidityPercentage?: number;
  /** Trading-fee bps taken on every swap (25–9900). Starting fee when a scheduler is on. */
  baseFeeBps?: number;
  endingFeeBps?: number;
  numberOfPeriod?: number;
  totalDuration?: number;
  baseFeeMode?: BaseFeeMode.FeeSchedulerLinear | BaseFeeMode.FeeSchedulerExponential;
  dynamicFeeEnabled?: boolean;
  /** % of trading fee routed to the creator (0–100). 0 = all to partner. */
  creatorTradingFeePercentage?: number;
  /** Pool creation fee, in SOL UI units (0.001–100). */
  poolCreationFee?: number;
  /** Migration fee % (0–99) and the creator's share of that fee (0–100). */
  migrationFeePercentage?: number;
  migrationCreatorFeePercentage?: number;
  migrationFeeOption?: MigrationFeeOption;
  tokenAuthorityOption?: TokenAuthorityOption;
  /** Use a time-based activation (recommended) vs slot-based. */
  activationType?: ActivationType;
}

/**
 * Product `/launch` PoolConfig knobs — PerpsPad SOL **standard** (3x) template
 * copied from on-chain config `AfDxbH6iSTCbzAGFXhgWViqvE4Nzd45as8jqVK26tEjw`
 * (PONSTONK; identical to other live SOL standard configs e.g. HELEKET).
 * Quote mint / feeClaimer stay ours (SV151 + treasury), not PerpsPad’s.
 */
export const MAINNET_CURVE_INPUT: BuildLaunchCurveInput = {
  totalTokenSupply: 1_000_000_000,
  tokenBaseDecimal: 6,
  tokenQuoteDecimal: 6,
  leftover: 0,
  // PerpsPad SOL standard was 34 / 460 quote units. On an SV151 pair those
  // dollars sit under the keeper bar, so the one-time config uses the
  // $3,000 / $80,000 print (Jupiter SV151 usdPrice 0.35016058752008,
  // 2026-09-25T08:21:12Z). Fees, supply, LP, and DAMM v2 stay the standard.
  // initialMarketCap: 34,
  // migrationMarketCap: 460,
  initialMarketCap: 8567.497619440008,
  migrationMarketCap: 228466.60318506687,
  partnerLiquidityPercentage: 0,
  partnerPermanentLockedLiquidityPercentage: 50,
  creatorLiquidityPercentage: 0,
  creatorPermanentLockedLiquidityPercentage: 50,
  baseFeeBps: 400,
  endingFeeBps: 250,
  numberOfPeriod: 60,
  totalDuration: 300,
  baseFeeMode: BaseFeeMode.FeeSchedulerExponential,
  dynamicFeeEnabled: true,
  creatorTradingFeePercentage: 0,
  poolCreationFee: 0,
  migrationFeePercentage: 0,
  migrationCreatorFeePercentage: 0,
  migrationFeeOption: MigrationFeeOption.FixedBps100,
  tokenAuthorityOption: TokenAuthorityOption.CreatorUpdateAuthority,
  activationType: ActivationType.Slot,
};

/**
 * Devnet curve: same fee schedule, quoted in test SOL (9 decimals) and sized so
 * faucet SOL goes a long way (opens at ~20 SOL market cap, graduates at ~200).
 */
export const DEVNET_CURVE_INPUT: BuildLaunchCurveInput = {
  ...MAINNET_CURVE_INPUT,
  tokenQuoteDecimal: 9,
  initialMarketCap: 20,
  migrationMarketCap: 200,
};

export function curveInputFor(cluster: LaunchCluster): BuildLaunchCurveInput {
  return cluster === 'devnet' ? DEVNET_CURVE_INPUT : MAINNET_CURVE_INPUT;
}

/** The curve of the cluster the pad runs on. */
export const LAUNCHPAD_CURVE_INPUT = curveInputFor(LAUNCH_CLUSTER);

/** `ConfigParameters` for the one partner PoolConfig (admin `createConfig`). */
export function buildLaunchpadConfigParameters(cluster: LaunchCluster = LAUNCH_CLUSTER): ConfigParameters {
  return buildLaunchCurve(curveInputFor(cluster));
}

/**
 * Build a full DBC `ConfigParameters` for an SV151-quoted launch using safe
 * defaults. The returned object can be spread straight into
 * `client.partner.createConfig(...)` (one-time launchpad config).
 */
export function buildLaunchCurve(input: BuildLaunchCurveInput): ConfigParameters {
  const partnerLiquidityPercentage = input.partnerLiquidityPercentage ?? 0;
  const partnerPermanentLockedLiquidityPercentage =
    input.partnerPermanentLockedLiquidityPercentage ?? 100;
  const creatorLiquidityPercentage = input.creatorLiquidityPercentage ?? 0;
  const creatorPermanentLockedLiquidityPercentage =
    input.creatorPermanentLockedLiquidityPercentage ?? 0;

  const baseFeeBps = input.baseFeeBps ?? 100; // 1%
  const endingFeeBps = input.endingFeeBps ?? baseFeeBps;
  const numberOfPeriod = input.numberOfPeriod ?? 0;
  const totalDuration = input.totalDuration ?? 0;
  const baseFeeMode = input.baseFeeMode ?? BaseFeeMode.FeeSchedulerLinear;
  const migrationFeeOption = input.migrationFeeOption ?? MigrationFeeOption.Customizable;

  const baseFeeParams: BaseFeeParams = {
    baseFeeMode,
    feeSchedulerParam: {
      startingFeeBps: baseFeeBps,
      endingFeeBps,
      numberOfPeriod,
      totalDuration,
    },
  };

  const buildParams: BuildCurveWithMarketCapParams = {
    token: {
      tokenType: TokenType.SPLToken,
      tokenBaseDecimal: input.tokenBaseDecimal,
      tokenQuoteDecimal: input.tokenQuoteDecimal,
      tokenAuthorityOption: input.tokenAuthorityOption ?? TokenAuthorityOption.Immutable,
      totalTokenSupply: input.totalTokenSupply,
      leftover: input.leftover ?? 0,
    },
    fee: {
      baseFeeParams,
      dynamicFeeEnabled: input.dynamicFeeEnabled ?? false,
      collectFeeMode: CollectFeeMode.QuoteToken,
      creatorTradingFeePercentage: input.creatorTradingFeePercentage ?? 0,
      poolCreationFee: input.poolCreationFee ?? 0,
      enableFirstSwapWithMinFee: false,
    },
    migration: {
      migrationOption: MigrationOption.MET_DAMM_V2,
      migrationFeeOption,
      migrationFee: {
        feePercentage: input.migrationFeePercentage ?? 0,
        creatorFeePercentage: input.migrationCreatorFeePercentage ?? 0,
      },
    },
    liquidityDistribution: {
      partnerPermanentLockedLiquidityPercentage,
      partnerLiquidityPercentage,
      creatorPermanentLockedLiquidityPercentage,
      creatorLiquidityPercentage,
    },
    lockedVesting: {
      totalLockedVestingAmount: 0,
      numberOfVestingPeriod: 0,
      cliffUnlockAmount: 0,
      totalVestingDuration: 0,
      cliffDurationFromMigrationTime: 0,
    },
    activationType: input.activationType ?? ActivationType.Timestamp,
    initialMarketCap: input.initialMarketCap,
    migrationMarketCap: input.migrationMarketCap,
  };

  const config = buildCurveWithMarketCap(buildParams);
  // Customizable DAMM v2 rejects an all-zero migrated pool fee. FixedBps*
  // options (PerpsPad uses FixedBps100) leave migratedPoolFee at zeros.
  if (migrationFeeOption === MigrationFeeOption.Customizable) {
    config.migratedPoolFee = {
      collectFeeMode: CollectFeeMode.QuoteToken,
      dynamicFee: 0,
      poolFeeBps: 100,
    };
  }
  config.compoundingFeeBps = 0;
  return config;
}
