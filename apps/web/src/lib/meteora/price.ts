/**
 * Spot price from a DBC sqrt price (Q64.64).
 * quote UI per 1 base token, both tokens 6 decimals on this pad.
 */
export function quoteUiPerToken(sqrtPrice: bigint, baseDecimals = 6, quoteDecimals = 6): number {
  if (sqrtPrice <= 0n) return 0;
  // (sqrt/2^64)^2 * 10^(baseDecimals - quoteDecimals)
  const scalePow = baseDecimals - quoteDecimals;
  const scale = scalePow >= 0 ? 10n ** BigInt(scalePow) : 1n;
  const num = sqrtPrice * sqrtPrice * scale;
  const den = 1n << 128n;
  const micro = 1_000_000_000_000n;
  const scaled = (num * micro) / (scalePow >= 0 ? den : den * 10n ** BigInt(-scalePow));
  return Number(scaled) / 1e12;
}

/** Raw token units (6 decimals) from a UI amount string. Rejects junk. */
export function uiToRaw(amount: string, decimals = 6): bigint {
  const trimmed = amount.trim();
  if (!/^\d+(\.\d+)?$/.test(trimmed)) return 0n;
  const [whole, frac = ''] = trimmed.split('.');
  const fracPadded = (frac + '0'.repeat(decimals)).slice(0, decimals);
  return BigInt(whole || '0') * 10n ** BigInt(decimals) + BigInt(fracPadded || '0');
}
