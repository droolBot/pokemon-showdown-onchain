/** What a SOL battle pays: both stakes, less a fee of 2.5% of the pot, rounded down to a lamport (services/battle-service). */
export function payout(stakeSol: number) {
  const pot = Math.round(stakeSol * 1e9) * 2;
  const fee = Math.floor((pot * 250) / 10_000);
  return { pot: pot / 1e9, fee: fee / 1e9, winner: (pot - fee) / 1e9 };
}
