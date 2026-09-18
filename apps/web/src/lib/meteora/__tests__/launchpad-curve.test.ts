import { describe, expect, it } from 'vitest';
import { CollectFeeMode } from '@meteora-ag/dynamic-bonding-curve-sdk';
import { buildLaunchpadConfigParameters, LAUNCHPAD_CURVE_INPUT } from '../curve';

describe('locked launchpad PoolConfig curve input', () => {
  it('pins supply, decimals, 3k/80k mcap, 1% quote fee, 50/50 split, 100% partner lock', () => {
    expect(LAUNCHPAD_CURVE_INPUT.totalTokenSupply).toBe(1_000_000_000_000);
    expect(LAUNCHPAD_CURVE_INPUT.tokenBaseDecimal).toBe(6);
    expect(LAUNCHPAD_CURVE_INPUT.tokenQuoteDecimal).toBe(6);
    expect(LAUNCHPAD_CURVE_INPUT.initialMarketCap).toBe(3_000);
    expect(LAUNCHPAD_CURVE_INPUT.migrationMarketCap).toBe(80_000);
    expect(LAUNCHPAD_CURVE_INPUT.baseFeeBps).toBe(100);
    expect(LAUNCHPAD_CURVE_INPUT.creatorTradingFeePercentage).toBe(50);
    expect(LAUNCHPAD_CURVE_INPUT.poolCreationFee).toBe(0);
    expect(LAUNCHPAD_CURVE_INPUT.migrationFeePercentage).toBe(0);
    expect(LAUNCHPAD_CURVE_INPUT.partnerLiquidityPercentage).toBe(0);
    expect(LAUNCHPAD_CURVE_INPUT.partnerPermanentLockedLiquidityPercentage).toBe(100);
    expect(LAUNCHPAD_CURVE_INPUT.creatorLiquidityPercentage).toBe(0);
    expect(LAUNCHPAD_CURVE_INPUT.creatorPermanentLockedLiquidityPercentage).toBe(0);
  });

  it('buildLaunchpadConfigParameters applies DAMM v2 100 bps migrated fee and quote-only collect', () => {
    const cfg = buildLaunchpadConfigParameters();
    expect(cfg.tokenDecimal).toBe(6);
    expect(cfg.tokenType).toBe(0); // SPL
    expect(cfg.collectFeeMode).toBe(CollectFeeMode.QuoteToken);
    expect(cfg.creatorTradingFeePercentage).toBe(50);
    expect(cfg.partnerPermanentLockedLiquidityPercentage).toBe(100);
    expect(cfg.partnerLiquidityPercentage).toBe(0);
    expect(cfg.migratedPoolFee.poolFeeBps).toBe(100);
    expect(cfg.migratedPoolFee.dynamicFee).toBe(0);
    expect(Number(cfg.poolCreationFee)).toBe(0);
  });
});
