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
} from '@meteora-ag/dynamic-bonding-curve-sdk';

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
  /** Trading-fee bps taken on every swap (25–9900). */
  baseFeeBps?: number;
  /** % of trading fee routed to the creator (0–100). 0 = all to partner. */
  creatorTradingFeePercentage?: number;
  /** Pool creation fee, in SOL UI units (0.001–100). */
  poolCreationFee?: number;
  /** Migration fee % (0–99) and the creator's share of that fee (0–100). */
  migrationFeePercentage?: number;
  migrationCreatorFeePercentage?: number;
  /** Use a time-based activation (recommended) vs slot-based. */
  activationType?: ActivationType;
}

/**
 * Locked product `/launch` PoolConfig knobs. One shared config for the pad —
 * do not invent a second curve builder. `buildLaunchCurve` remains the only
 * builder; this is just the pinned input (start ~3k SV151 / graduate ~80k).
 */
export const LAUNCHPAD_CURVE_INPUT: BuildLaunchCurveInput = {
  totalTokenSupply: 1_000_000_000_000,
  tokenBaseDecimal: 6,
  tokenQuoteDecimal: 6,
  leftover: 0,
  initialMarketCap: 3_000,
  migrationMarketCap: 80_000,
  partnerLiquidityPercentage: 0,
  partnerPermanentLockedLiquidityPercentage: 100,
  creatorLiquidityPercentage: 0,
  creatorPermanentLockedLiquidityPercentage: 0,
  baseFeeBps: 100,
  creatorTradingFeePercentage: 50,
  poolCreationFee: 0,
  migrationFeePercentage: 0,
  migrationCreatorFeePercentage: 0,
};

/** `ConfigParameters` for the one partner PoolConfig (admin `createConfig`). */
export function buildLaunchpadConfigParameters(): ConfigParameters {
  return buildLaunchCurve(LAUNCHPAD_CURVE_INPUT);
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
  const endingFeeBps = baseFeeBps;

  const buildParams: BuildCurveWithMarketCapParams = {
    token: {
      tokenType: TokenType.SPLToken,
      tokenBaseDecimal: input.tokenBaseDecimal,
      tokenQuoteDecimal: input.tokenQuoteDecimal,
      tokenAuthorityOption: TokenAuthorityOption.Immutable,
      totalTokenSupply: input.totalTokenSupply,
      leftover: input.leftover ?? 0,
    },
    fee: {
      baseFeeParams: {
        baseFeeMode: BaseFeeMode.FeeSchedulerLinear,
        feeSchedulerParam: {
          startingFeeBps: baseFeeBps,
          endingFeeBps,
          numberOfPeriod: 0,
          totalDuration: 0,
        },
      },
      dynamicFeeEnabled: false,
      collectFeeMode: CollectFeeMode.QuoteToken,
      creatorTradingFeePercentage: input.creatorTradingFeePercentage ?? 0,
      poolCreationFee: input.poolCreationFee ?? 0,
      enableFirstSwapWithMinFee: false,
    },
    migration: {
      migrationOption: MigrationOption.MET_DAMM_V2,
      migrationFeeOption: MigrationFeeOption.Customizable,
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
  // The on-chain DBC program rejects an all-zero migrated pool fee when the
  // migration fee option is Customizable (it expects explicit DAMM v2 fees).
  // Set a valid flat 1% pool fee (range [10, 1000] bps).
  config.migratedPoolFee = {
    collectFeeMode: CollectFeeMode.QuoteToken,
    dynamicFee: 0, // Disabled
    poolFeeBps: 100, // 1%
  };
  config.compoundingFeeBps = 0;
  return config;
}
