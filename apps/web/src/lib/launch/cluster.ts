/**
 * Which Solana cluster the launchpad runs on — client-safe.
 *
 * Devnet for now: coins trade against test SOL and their card reserves buy test
 * cards from the devnet marketplace, so nothing real is spent. Set
 * NEXT_PUBLIC_LAUNCH_CLUSTER=mainnet-beta (and rebuild) to go live on SV151.
 */
export type LaunchCluster = 'devnet' | 'mainnet-beta';

export const LAUNCH_CLUSTER: LaunchCluster =
  process.env.NEXT_PUBLIC_LAUNCH_CLUSTER === 'mainnet-beta' ? 'mainnet-beta' : 'devnet';

export const PAD_ON_DEVNET = LAUNCH_CLUSTER === 'devnet';

/** What every coin is paired with: test SOL on devnet, SV151 on mainnet. */
export const QUOTE_SYMBOL = PAD_ON_DEVNET ? 'SOL' : 'SV151';
export const QUOTE_DECIMALS = PAD_ON_DEVNET ? 9 : 6;

export function solscanUrl(kind: 'token' | 'account' | 'tx', id: string): string {
  return `https://solscan.io/${kind}/${id}${PAD_ON_DEVNET ? '?cluster=devnet' : ''}`;
}
