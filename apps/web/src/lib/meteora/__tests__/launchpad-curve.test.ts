import { describe, expect, it } from 'vitest';
import {
  ActivationType,
  BaseFeeMode,
  CollectFeeMode,
  MigrationFeeOption,
  TokenAuthorityOption,
} from '@meteora-ag/dynamic-bonding-curve-sdk';
import { buildLaunchpadConfigParameters, MAINNET_CURVE_INPUT as LAUNCHPAD_CURVE_INPUT } from '../curve';
import { quoteUiPerToken } from '../price';

describe('PerpsPad-copied launchpad PoolConfig curve input', () => {
  it('pins PerpsPad SOL standard knobs (1B, SV151 $3k/$80k mcap, 4%→2.5% exp fee, 50/50 lock)', () => {
    expect(LAUNCHPAD_CURVE_INPUT.totalTokenSupply).toBe(1_000_000_000);
    expect(LAUNCHPAD_CURVE_INPUT.tokenBaseDecimal).toBe(6);
    expect(LAUNCHPAD_CURVE_INPUT.tokenQuoteDecimal).toBe(6);
    // 34 / 460 was the SOL-unit template. SV151 uses the dollar conversion.
    expect(LAUNCHPAD_CURVE_INPUT.initialMarketCap).toBe(8567.497619440008);
    expect(LAUNCHPAD_CURVE_INPUT.migrationMarketCap).toBe(228466.60318506687);
    expect(LAUNCHPAD_CURVE_INPUT.baseFeeBps).toBe(400);
    expect(LAUNCHPAD_CURVE_INPUT.endingFeeBps).toBe(250);
    expect(LAUNCHPAD_CURVE_INPUT.numberOfPeriod).toBe(60);
    expect(LAUNCHPAD_CURVE_INPUT.totalDuration).toBe(300);
    expect(LAUNCHPAD_CURVE_INPUT.baseFeeMode).toBe(BaseFeeMode.FeeSchedulerExponential);
    expect(LAUNCHPAD_CURVE_INPUT.dynamicFeeEnabled).toBe(true);
    expect(LAUNCHPAD_CURVE_INPUT.creatorTradingFeePercentage).toBe(0);
    expect(LAUNCHPAD_CURVE_INPUT.poolCreationFee).toBe(0);
    expect(LAUNCHPAD_CURVE_INPUT.migrationFeePercentage).toBe(0);
    expect(LAUNCHPAD_CURVE_INPUT.migrationFeeOption).toBe(MigrationFeeOption.FixedBps100);
    expect(LAUNCHPAD_CURVE_INPUT.partnerLiquidityPercentage).toBe(0);
    expect(LAUNCHPAD_CURVE_INPUT.partnerPermanentLockedLiquidityPercentage).toBe(50);
    expect(LAUNCHPAD_CURVE_INPUT.creatorLiquidityPercentage).toBe(0);
    expect(LAUNCHPAD_CURVE_INPUT.creatorPermanentLockedLiquidityPercentage).toBe(50);
    expect(LAUNCHPAD_CURVE_INPUT.tokenAuthorityOption).toBe(TokenAuthorityOption.CreatorUpdateAuthority);
    expect(LAUNCHPAD_CURVE_INPUT.activationType).toBe(ActivationType.Slot);
  });

  it('buildLaunchpadConfigParameters matches on-chain PerpsPad fee/LP/migration encoding', () => {
    const cfg = buildLaunchpadConfigParameters('mainnet-beta');
    expect(cfg.tokenDecimal).toBe(6);
    expect(cfg.tokenType).toBe(0);
    expect(cfg.collectFeeMode).toBe(CollectFeeMode.QuoteToken);
    expect(cfg.creatorTradingFeePercentage).toBe(0);
    expect(cfg.partnerPermanentLockedLiquidityPercentage).toBe(50);
    expect(cfg.creatorPermanentLockedLiquidityPercentage).toBe(50);
    expect(cfg.migrationFeeOption).toBe(MigrationFeeOption.FixedBps100);
    expect(cfg.activationType).toBe(ActivationType.Slot);
    expect(cfg.tokenUpdateAuthority).toBe(0);
    expect(cfg.poolFees.baseFee.baseFeeMode).toBe(BaseFeeMode.FeeSchedulerExponential);
    expect(cfg.poolFees.baseFee.firstFactor).toBe(60);
    expect(Number(cfg.poolFees.baseFee.secondFactor)).toBe(5);
    expect(Number(cfg.poolFees.baseFee.thirdFactor)).toBe(78);
    expect(Number(cfg.poolFees.baseFee.cliffFeeNumerator)).toBe(40_000_000);
    expect(cfg.poolFees.dynamicFee?.variableFeeControl).toBe(2391);
    expect(cfg.poolFees.dynamicFee?.filterPeriod).toBe(10);
    expect(cfg.migratedPoolFee.poolFeeBps).toBe(0);
    expect(cfg.migratedPoolFee.dynamicFee).toBe(0);
    expect(Number(cfg.poolCreationFee)).toBe(0);
  });

  it('sqrt start price matches the SV151 initial market cap', () => {
    const cfg = buildLaunchpadConfigParameters('mainnet-beta');
    const price = quoteUiPerToken(BigInt(cfg.sqrtStartPrice.toString()));
    const expected = LAUNCHPAD_CURVE_INPUT.initialMarketCap / LAUNCHPAD_CURVE_INPUT.totalTokenSupply;
    expect(Math.abs(price - expected) / expected).toBeLessThan(0.02);
    expect(cfg.migrationQuoteThreshold.toString()).toBe('37064799839');
  });
});
