/**
 * In-memory treasury store (per-cluster). Holds the live `TreasuryState` — now
 * centered on **gacha spin credits**, not a card inventory. Revenue sweeps add
 * buying power; `buySpins` converts buying power into spin credits (packs);
 * `creditSpin` fulfills a spin via Collector Crypt (VRF → real card to winner).
 *
 * In production this is Redis (server-kit getRedis); without Redis it falls
 * back to a per-instance map so the launchpad is demoable standalone.
 */
import type {
  TreasuryState,
  SpinResult,
  GachaPackType,
  ManualPrize,
} from '@/lib/launch/treasury';
import { PACK_PRICE_USDC } from '@/lib/launch/treasury';

const stores = new Map<string, TreasuryState>();

export function getTreasuryState(cluster: 'mainnet-beta' | 'devnet'): TreasuryState {
  if (!stores.has(cluster)) {
    stores.set(cluster, {
      accruedQuote: '0',
      swapTarget: 'USDC',
      balanceUsd: 0,
      balanceSol: 0,
      spinCredits: 0,
      totalSpinsBought: 0,
      totalSpinsFulfilled: 0,
      totalSpentUsd: 0,
      recentSpins: [],
      sv151HeldUsd: 0,
      manualPrizes: [],
    });
  }
  return stores.get(cluster)!;
}

export function accrueTreasury(cluster: 'mainnet-beta' | 'devnet', quoteLamports: string): TreasuryState {
  const s = getTreasuryState(cluster);
  s.accruedQuote = (BigInt(s.accruedQuote) + BigInt(quoteLamports)).toString();
  return s;
}

export function convertTreasury(
  cluster: 'mainnet-beta' | 'devnet',
  target: TreasuryState['swapTarget'],
  usdcOut: number,
  solOut: number,
): TreasuryState {
  const s = getTreasuryState(cluster);
  s.swapTarget = target;
  s.balanceUsd += usdcOut;
  s.balanceSol += solOut;
  s.accruedQuote = '0';
  return s;
}

/** Add buying power to the treasury (revenue sweeps) without touching accrued SV151. */
export function addTreasuryBuyingPower(cluster: 'mainnet-beta' | 'devnet', usd: number): TreasuryState {
  const s = getTreasuryState(cluster);
  s.balanceUsd += usd;
  return s;
}

/** Buy gacha spins (packs) with the treasury's buying power. Each spin = 1 random real card. */
export function buySpinsStore(
  cluster: 'mainnet-beta' | 'devnet',
  packType: GachaPackType,
  count: number,
  memos: (string | null)[],
): TreasuryState {
  const s = getTreasuryState(cluster);
  const cost = PACK_PRICE_USDC[packType] * count;
  if (s.balanceUsd < cost) throw Object.assign(new Error('not enough buying power'), { code: 'insufficient_funds' });
  s.balanceUsd -= cost;
  s.totalSpentUsd += cost;
  s.spinCredits += count;
  s.totalSpinsBought += count;
  // Stash pending memos for later fulfillment (server-side map, not in the public state).
  pendingMemos.set(cluster, [...(pendingMemos.get(cluster) ?? []), ...memos]);
  return s;
}

/** Take one pending Collector Crypt memo (a loaded spin), or null if none. */
export function takePendingMemo(cluster: 'mainnet-beta' | 'devnet'): string | null {
  const list = pendingMemos.get(cluster) ?? [];
  const memo = list.find((m) => m) ?? null;
  if (memo) pendingMemos.set(cluster, list.filter((m) => m !== memo));
  return memo;
}

/** Fulfill (credit) one spin: decrement spinCredits, record the winner. Returns the result. */
export function creditSpinStore(cluster: 'mainnet-beta' | 'devnet', result: SpinResult): TreasuryState {
  const s = getTreasuryState(cluster);
  s.spinCredits = Math.max(0, s.spinCredits - 1);
  s.totalSpinsFulfilled += 1;
  s.recentSpins = [result, ...s.recentSpins].slice(0, 25);
  return s;
}

/** Optional manual marketplace prize (Tensor / Magic Eden) — not the default. */
export function addManualPrizeStore(cluster: 'mainnet-beta' | 'devnet', prize: ManualPrize): TreasuryState {
  const s = getTreasuryState(cluster);
  s.manualPrizes = [prize, ...s.manualPrizes].slice(0, 25);
  s.balanceUsd = Math.max(0, s.balanceUsd - prize.priceUsd);
  s.totalSpentUsd += prize.priceUsd;
  return s;
}

const pendingMemos = new Map<string, (string | null)[]>();
