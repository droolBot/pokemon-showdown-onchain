/** Next.js server start hook: runs the card-reserve auto-buy loop when its wallet is configured. */
export async function register() {
  if (process.env.NEXT_RUNTIME !== 'nodejs' || !process.env.RESERVE_SECRET_KEY) return;
  const { startReserveLoop } = await import('./lib/server/cardReserve');
  startReserveLoop();
}
