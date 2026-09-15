/**
 * In-memory revenue store (per-cluster). In production this is Redis (server-kit
 * getRedis); without Redis it falls back to a per-instance map so the launchpad
 * is demoable standalone. Holds per-stream accrual + the recent real cards
 * each stream funded, and sweeps accrued revenue into the card-purchase
 * treasury (→ buys real Pokémon cards).
 */
import {
  REVENUE_STREAMS,
  defaultRevenueConfig,
  type RevenueStreamId,
  type RevenueStreamState,
  type RevenueState,
  type RevenueConfig,
} from '@/lib/launch/revenue';
import { addTreasuryBuyingPower, getTreasuryState } from '@/lib/server/treasuryStore';

interface InternalStream extends RevenueStreamState {
  sweptUsd: number;
  recentCards: { name: string; supplier: string; priceUsd: number }[];
}

const stores = new Map<string, { config: RevenueConfig; streams: Map<RevenueStreamId, InternalStream> }>();

function getStore(cluster: 'mainnet-beta' | 'devnet') {
  const k = cluster;
  if (!stores.has(k)) {
    const config = defaultRevenueConfig();
    const streams = new Map<RevenueStreamId, InternalStream>();
    for (const m of REVENUE_STREAMS) {
      streams.set(m.id, {
        id: m.id,
        enabled: config[m.id].enabled,
        accruedUsd: 0,
        sweptUsd: 0,
        recentCards: [],
      });
    }
    stores.set(k, { config, streams });
  }
  return stores.get(k)!;
}

export function getRevenueState(cluster: 'mainnet-beta' | 'devnet'): RevenueState {
  const { config, streams } = getStore(cluster);
  const list: RevenueStreamState[] = REVENUE_STREAMS.map((m) => {
    const s = streams.get(m.id)!;
    return {
      id: s.id,
      enabled: s.enabled,
      accruedUsd: s.accruedUsd,
      sweptUsd: s.sweptUsd,
      recentCards: s.recentCards.slice(0, 5),
    };
  });
  const totalAccruedUsd = list.filter((s) => s.enabled).reduce((a, s) => a + s.accruedUsd, 0);
  const totalSweptUsd = list.reduce((a, s) => a + s.sweptUsd, 0);
  const sv151HeldUsd = list.find((s) => s.id === 'sv151-buy-pressure')?.sweptUsd ?? 0;
  return { streams: list, totalAccruedUsd, totalSweptUsd, sv151HeldUsd, config };
}

export function accrueRevenueStore(
  cluster: 'mainnet-beta' | 'devnet',
  stream: RevenueStreamId,
  amountUsd: number,
): RevenueState {
  const { streams } = getStore(cluster);
  const s = streams.get(stream);
  if (s && s.enabled) s.accruedUsd += amountUsd;
  return getRevenueState(cluster);
}

export function setRevenueConfigStore(
  cluster: 'mainnet-beta' | 'devnet',
  partial: Partial<RevenueConfig>,
): RevenueState {
  const store = getStore(cluster);
  for (const [id, cfg] of Object.entries(partial)) {
    store.config[id as RevenueStreamId] = { ...store.config[id as RevenueStreamId], ...cfg };
    const s = store.streams.get(id as RevenueStreamId);
    if (s) s.enabled = store.config[id as RevenueStreamId].enabled;
  }
  return getRevenueState(cluster);
}

/** Sweep all accrued revenue into the card-purchase treasury (→ buys real cards). */
export function sweepRevenueStore(cluster: 'mainnet-beta' | 'devnet'): RevenueState {
  const { streams } = getStore(cluster);
  let sweptTotal = 0;
  for (const s of streams.values()) {
    if (s.enabled && s.accruedUsd > 0) {
      s.sweptUsd += s.accruedUsd;
      sweptTotal += s.accruedUsd;
      s.accruedUsd = 0;
    }
  }
  if (sweptTotal > 0) addTreasuryBuyingPower(cluster, sweptTotal);
  void getTreasuryState(cluster); // touch
  return getRevenueState(cluster);
}

/** Record that a real card purchase was funded by a stream (tooltip proof). */
export function recordCardFundedByStore(
  cluster: 'mainnet-beta' | 'devnet',
  stream: RevenueStreamId,
  card: { name: string; supplier: string; priceUsd: number },
): void {
  const { streams } = getStore(cluster);
  const s = streams.get(stream);
  if (s) s.recentCards = [card, ...s.recentCards].slice(0, 5);
}
