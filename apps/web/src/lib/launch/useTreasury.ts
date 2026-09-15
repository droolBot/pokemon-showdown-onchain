'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  treasuryBrowser,
  type TreasuryState,
  type SpinResult,
  type GachaPackType,
  type MarketplaceListing,
  type ManualPrize,
} from './treasury.js';

/**
 * Live treasury state for the /launch UI. Polls `/api/launch/treasury` and
 * exposes the spin-credit lifecycle: `buySpins` (revenue → gacha spins),
 * `creditSpin` (a reward mechanic credits a spin to a user → Collector Crypt
 * fulfills it with a random real card via VRF), and the optional manual
 * marketplace prize path.
 */
export function useTreasury(cluster: 'mainnet-beta' | 'devnet' = 'mainnet-beta') {
  const [state, setState] = useState<TreasuryState | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const refresh = useCallback(async () => {
    try {
      const s = await treasuryBrowser.getState(cluster);
      setState(s);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'treasury unavailable');
    }
  }, [cluster]);

  useEffect(() => {
    void refresh();
    const id = setInterval(refresh, 15_000);
    return () => clearInterval(id);
  }, [refresh]);

  const runState = async (fn: () => Promise<TreasuryState>) => {
    setBusy(true);
    setError(null);
    try {
      const res = await fn();
      setState(res);
      return res;
    } catch (e) {
      setError(e instanceof Error ? e.message : 'treasury action failed');
      throw e;
    } finally {
      setBusy(false);
    }
  };

  const runSpin = async <T>(fn: () => Promise<T>): Promise<T> => {
    setBusy(true);
    setError(null);
    try {
      const res = await fn();
      await refresh();
      return res;
    } catch (e) {
      setError(e instanceof Error ? e.message : 'treasury action failed');
      throw e;
    } finally {
      setBusy(false);
    }
  };

  return {
    state,
    error,
    busy,
    refresh,
    accrue: (lamports: string) => runState(() => treasuryBrowser.accrue(lamports, cluster)),
    swap: () => runState(() => treasuryBrowser.swap(cluster)),
    buySpins: (packType: GachaPackType, count: number) =>
      runState(() => treasuryBrowser.buySpins(packType, count, cluster)),
    /** Credit a gacha spin to a user (reward mechanic) → Collector Crypt delivers a random real card. */
    creditSpin: (user: string) => runSpin<SpinResult>(() => treasuryBrowser.creditSpin(user, cluster)),
    /** Optional manual marketplace prize (Tensor / Magic Eden) — not the default. */
    buyMarketplaceCard: (listing: MarketplaceListing) =>
      runSpin<ManualPrize>(() => treasuryBrowser.buyMarketplaceCard(listing, cluster)),
  };
}
