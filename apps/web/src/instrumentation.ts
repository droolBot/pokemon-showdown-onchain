/**
 * Next.js server start hook: runs the card-reserve auto-buy loop. On devnet (the
 * default) its wallet comes from the vault key; on mainnet it needs RESERVE_SECRET_KEY.
 * The loop itself does nothing until it has a wallet and a live coin.
 */
export async function register() {
  // Keep the import inside this block: Next only drops it from the edge bundle when the
  // whole branch is dead code (an early `return` isn't enough).
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    const mainnet = process.env.NEXT_PUBLIC_LAUNCH_CLUSTER === 'mainnet-beta';
    if (mainnet && !process.env.RESERVE_SECRET_KEY) return;
    const { startReserveLoop } = await import('./lib/server/cardReserve');
    startReserveLoop();
  }
}
