/**
 * Launch registry: coins created through this pad (metadata the chain does not index for us).
 * Redis holds one hash field per coin and one candle list per coin, read fresh on every call, so
 * the reserve loop, the API routes and a second server never overwrite each other's writes with a
 * stale copy (the old single blob + per-process cache did: a candle push erased a reserve buy).
 * ponytail: without Redis (local dev) the KV is in-memory, so new launches last until restart.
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

const LAUNCHES = 'sv151:launchpad:launches'; // hash: mint → LaunchRecord JSON
const candlesKey = (mint: string) => `sv151:launchpad:candles:${mint}`;
const MAX_CANDLES = 480;
const PENDING_MS = 20 * 60 * 1000;

const parse = <T>(raw: string | null | undefined): T | null => {
  try { return raw ? (JSON.parse(raw) as T) : null; } catch { return null; }
};

let migrated: Promise<void> | undefined;
/** One-time import of the old single-blob store (Redis key + .data file), never overwriting newer rows. */
function migrate(): Promise<void> {
  return (migrated ??= (async () => {
    const kv = getRedis();
    let disk: string | null = null;
    try { disk = fs.readFileSync(path.join(process.cwd(), '.data', 'launchpad', 'registry.json'), 'utf8'); } catch { /* none */ }
    for (const raw of [await kv.get('sv151:launchpad:store'), disk]) {
      const old = parse<{ launches?: LaunchRecord[]; candles?: Record<string, Candle[]> }>(raw);
      for (const l of old?.launches ?? []) if (!(await kv.hget(LAUNCHES, l.mint))) await kv.hset(LAUNCHES, l.mint, JSON.stringify(l));
      for (const [mint, c] of Object.entries(old?.candles ?? {})) if (!(await kv.get(candlesKey(mint)))) await kv.set(candlesKey(mint), JSON.stringify(c));
    }
  })().catch((e) => { migrated = undefined; throw e; }));
}

/** Coins taken off the pad. A coin can't be deleted on chain, so the app skips it everywhere it reads coins. */
export const HIDDEN_MINTS = new Set([
  'BByt3cmo2DRnxjq4NkVmobnNnAmdKqgC5xQUwCieStr2', // CHIKAPUH (devnet), removed at the owner's request 2026-12-14
]);

export async function upsertLaunch(row: LaunchRecord): Promise<void> {
  await migrate();
  await getRedis().hset(LAUNCHES, row.mint, JSON.stringify(row));
}

export async function getLaunch(mint: string): Promise<LaunchRecord | null> {
  if (HIDDEN_MINTS.has(mint)) return null;
  await migrate();
  return parse<LaunchRecord>(await getRedis().hget(LAUNCHES, mint));
}

export async function listLaunches(): Promise<LaunchRecord[]> {
  await migrate();
  const now = Date.now();
  return (await getRedis().hvals(LAUNCHES))
    .map((raw) => parse<LaunchRecord>(raw))
    .filter((l): l is LaunchRecord => !!l && !HIDDEN_MINTS.has(l.mint) && (l.status !== 'pending' || now - Date.parse(l.createdAt) < PENDING_MS));
}

export async function getCandles(mint: string): Promise<Candle[]> {
  await migrate();
  return parse<Candle[]>(await getRedis().get(candlesKey(mint))) ?? [];
}

export async function pushCandle(mint: string, candle: Candle): Promise<Candle[]> {
  const list = await getCandles(mint);
  const last = list[list.length - 1];
  if (last && candle.t - last.t < 60 && candle.volume <= 0) return list;
  const kept = [...list, candle].slice(-MAX_CANDLES);
  await getRedis().set(candlesKey(mint), JSON.stringify(kept));
  return kept;
}

/** Public shape — image bytes stay on the server. */
export function publicLaunch(row: LaunchRecord) {
  const { imageB64: _b64, imageMime: _mime, ...rest } = row;
  void _b64;
  void _mime;
  return rest;
}
