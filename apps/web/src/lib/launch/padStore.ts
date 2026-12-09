/**
 * Launch registry: coins created through this pad (metadata the chain does
 * not index for us). Disk is the local source of truth; Redis is written
 * too when it is up so more than one server can see the same list.
 */
import fs from 'node:fs';
import path from 'node:path';
import { getRedis } from '@battler/server-kit';
import type { ReserveState } from './cardReserve';

export type Candle = { t: number; price: number; volume: number };

export type LaunchRecord = {
  mint: string;
  pool: string;
  config: string;
  name: string;
  symbol: string;
  description: string;
  image: string;
  imageMime?: string;
  imageB64?: string;
  website?: string;
  twitter?: string;
  telegram?: string;
  creator: string;
  createdAt: string;
  devBuyUi: number;
  signature?: string;
  status: 'pending' | 'live';
  /** Pokémon whose cheapest graded card the coin's fees auto-buy (e.g. "Charizard"). */
  reserveTarget?: string;
  reserve?: ReserveState;
};

type Store = {
  launches: LaunchRecord[];
  candles: Record<string, Candle[]>;
};

const REDIS_KEY = 'sv151:launchpad:store';
const MAX_CANDLES = 480;
const PENDING_MS = 20 * 60 * 1000;

function dir(): string {
  return path.join(process.cwd(), '.data', 'launchpad');
}

function file(): string {
  return path.join(dir(), 'registry.json');
}

function empty(): Store {
  return { launches: [], candles: {} };
}

function readDisk(): Store {
  try {
    const raw = fs.readFileSync(file(), 'utf8');
    const parsed = JSON.parse(raw) as Store;
    if (!parsed || !Array.isArray(parsed.launches)) return empty();
    return { launches: parsed.launches, candles: parsed.candles ?? {} };
  } catch {
    return empty();
  }
}

function writeDisk(store: Store): void {
  fs.mkdirSync(dir(), { recursive: true });
  fs.writeFileSync(file(), JSON.stringify(store));
}

async function readRedis(): Promise<Store | null> {
  try {
    const raw = await getRedis().get(REDIS_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Store;
    if (!parsed || !Array.isArray(parsed.launches)) return null;
    return { launches: parsed.launches, candles: parsed.candles ?? {} };
  } catch {
    return null;
  }
}

async function writeRedis(store: Store): Promise<void> {
  try {
    await getRedis().set(REDIS_KEY, JSON.stringify(store));
  } catch {
    /* disk copy remains */
  }
}

function merge(a: Store, b: Store): Store {
  const byMint = new Map<string, LaunchRecord>();
  for (const row of [...a.launches, ...b.launches]) {
    const prev = byMint.get(row.mint);
    if (!prev || (prev.status === 'pending' && row.status === 'live')) byMint.set(row.mint, row);
  }
  const candles: Record<string, Candle[]> = { ...a.candles };
  for (const [mint, points] of Object.entries(b.candles)) {
    const merged = [...(candles[mint] ?? []), ...points];
    const seen = new Set<number>();
    candles[mint] = merged
      .filter((p) => {
        if (seen.has(p.t)) return false;
        seen.add(p.t);
        return true;
      })
      .sort((x, y) => x.t - y.t)
      .slice(-MAX_CANDLES);
  }
  return { launches: [...byMint.values()], candles };
}

let mem: Store | null = null;

export async function loadStore(): Promise<Store> {
  if (mem) return mem;
  const disk = readDisk();
  const redis = await readRedis();
  mem = redis ? merge(disk, redis) : disk;
  return mem;
}

async function save(store: Store): Promise<void> {
  mem = store;
  writeDisk(store);
  await writeRedis(store);
}

export async function upsertLaunch(row: LaunchRecord): Promise<void> {
  const store = await loadStore();
  const i = store.launches.findIndex((l) => l.mint === row.mint);
  if (i >= 0) store.launches[i] = row;
  else store.launches.push(row);
  await save(store);
}

export async function getLaunch(mint: string): Promise<LaunchRecord | null> {
  const store = await loadStore();
  return store.launches.find((l) => l.mint === mint) ?? null;
}

export async function listLaunches(): Promise<LaunchRecord[]> {
  const store = await loadStore();
  const now = Date.now();
  return store.launches.filter((l) => {
    if (l.status !== 'pending') return true;
    return now - Date.parse(l.createdAt) < PENDING_MS;
  });
}

export async function pushCandle(mint: string, candle: Candle): Promise<Candle[]> {
  const store = await loadStore();
  const list = store.candles[mint] ?? [];
  const last = list[list.length - 1];
  if (!last || candle.t - last.t >= 60 || candle.volume > 0) {
    list.push(candle);
    store.candles[mint] = list.slice(-MAX_CANDLES);
    await save(store);
  }
  return store.candles[mint] ?? [];
}

export async function getCandles(mint: string): Promise<Candle[]> {
  const store = await loadStore();
  return store.candles[mint] ?? [];
}

/** Public shape — image bytes stay on the server. */
export function publicLaunch(row: LaunchRecord) {
  const { imageB64: _b64, imageMime: _mime, ...rest } = row;
  void _b64;
  void _mime;
  return rest;
}
