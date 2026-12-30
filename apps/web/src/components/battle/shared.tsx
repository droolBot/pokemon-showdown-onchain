export const short = (k: string) => (k === 'BOT' ? 'Bot' : `${k.slice(0, 4)}…${k.slice(-4)}`);

/** Format crypto wager base units for display (lamports on-chain, credits in mock). */
export function formatCryptoWager(amount: number, onChain: boolean, currency = 'SOL'): string {
  if (onChain) {
    return `${(amount / 1_000_000_000).toLocaleString(undefined, { maximumFractionDigits: 5 })} ${currency}`; // 5: the winner of the smallest stake gets 0.0195
  }
  return `${amount.toLocaleString()} PokéCoin`;
}
