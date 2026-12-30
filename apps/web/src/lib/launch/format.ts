import { QUOTE_SYMBOL } from './cluster';

/* How the launchpad writes amounts, prices and addresses. */
export function fmtUsd(n: number | null | undefined): string {
  if (n == null || !Number.isFinite(n)) return '—';
  if (Math.abs(n) >= 1_000_000) return `$${(n / 1_000_000).toFixed(2)}M`;
  if (Math.abs(n) >= 1_000) return `$${(n / 1_000).toFixed(2)}k`;
  if (Math.abs(n) >= 1) return `$${n.toFixed(2)}`;
  return `$${n.toPrecision(3)}`;
}

export function fmtQuote(n: number | null | undefined): string {
  if (n == null || !Number.isFinite(n)) return '—';
  if (n < 0) return `-${fmtQuote(-n)}`;
  if (n === 0) return '0';
  if (n >= 1) return n.toLocaleString(undefined, { maximumFractionDigits: n >= 1000 ? 2 : 4 });
  const [digits, exp] = n.toExponential(3).split('e') as [string, string];
  const zeros = -Number(exp) - 1;
  if (zeros < 4) return String(Number(n.toPrecision(4)));
  // 0.0₇2007: exchanges write a very small price with its zeros counted
  return `0.0${String(zeros).replace(/\d/g, (d) => '₀₁₂₃₄₅₆₇₈₉'[+d]!)}${digits.replace(/\.?0+$/, '').replace('.', '')}`;
}

/** Dollars when there is a USD print (mainnet SV151), otherwise the quote amount itself. */
export function fmtMoney(usd: number | null | undefined, quote: number | null | undefined): string {
  if (usd != null && Number.isFinite(usd)) return fmtUsd(usd);
  return quote != null && Number.isFinite(quote) ? `${fmtQuote(quote)} ${QUOTE_SYMBOL}` : '—';
}

export function fmtPct(n: number | null | undefined): string {
  if (n == null || !Number.isFinite(n)) return '—';
  const sign = n > 0 ? '+' : '';
  return `${sign}${n.toFixed(2)}%`;
}

export function shortKey(value: string): string {
  if (value.length < 12) return value;
  return `${value.slice(0, 4)}…${value.slice(-4)}`;
}
