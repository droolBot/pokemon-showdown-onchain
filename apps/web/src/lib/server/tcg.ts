/**
 * Thin, cached server-side client for the public Pokémon TCG API
 * (api.pokemontcg.io). Used to (a) power the "Add Card" autocomplete with real
 * cards + official scans and (b) backfill real card images onto demo cards.
 * Results are cached in-process so the collection screen never hammers the API.
 */
import { getRedis } from '@battler/server-kit';

const API = 'https://api.pokemontcg.io/v2/cards';
const apiHeaders: Record<string, string> = process.env.POKEMONTCG_API_KEY
  ? { 'X-Api-Key': process.env.POKEMONTCG_API_KEY }
  : {};

const REDIS_IMG_PREFIX = 'tcgimg:';
const REDIS_IMG_TTL = 60 * 60 * 24 * 21; // 21 days — card art never changes

export interface TcgCard {
  id: string;
  name: string;
  number: string | null;
  rarity: string | null;
  set: string | null;
  year: string | null;
  image: string; // official scan (hi-res when available)
  thumb: string;
  /** Pokédex detail (browse only): "4/102", "Stage 2 · Fire · 120 HP", the illustrator */
  printedTotal?: number | null;
  stage?: string | null;
  types?: string[];
  hp?: string | null;
  artist?: string | null;
}

const TTL = 1000 * 60 * 60; // 1h
const searchCache = new Map<string, { at: number; cards: TcgCard[] }>();
const byIdCache = new Map<string, { at: number; card: TcgCard | null }>();
const imageCache = new Map<string, string | null>();

// Official TCG card-image CDNs (the API migrated scans to images.scrydex.com)
// plus the immutable NFT-art gateways our cNFT metadata points at (slow to
// fetch directly — the /api/cardimg proxy Redis-caches their bodies).
const IMAGE_HOSTS = new Set([
  'images.scrydex.com',
  'images.pokemontcg.io',
  'tcg.pokemon.com', // the official card back
  'gateway.irys.xyz',
  'arweave.net',
]);

/** Only allow storing/proxying card images from a known card-art CDN. */
export function isAllowedCardImage(url: unknown): url is string {
  if (typeof url !== 'string') return false;
  try {
    return IMAGE_HOSTS.has(new URL(url).hostname);
  } catch {
    return false;
  }
}

/**
 * Rewrite a card-image URL to go through our same-origin `/api/cardimg` proxy
 * (Redis-cached body) when the host is a slow NFT gateway. Official TCG CDNs
 * are fast + browser-cached — leave those direct.
 */
const SLOW_IMAGE_HOSTS = new Set(['gateway.irys.xyz', 'arweave.net']);
export function proxiedCardImage<T extends string | null | undefined>(url: T): T | string {
  if (!url) return url;
  try {
    if (SLOW_IMAGE_HOSTS.has(new URL(url).hostname)) return `/api/cardimg?u=${encodeURIComponent(url)}`;
  } catch {
    /* not a URL — leave as-is */
  }
  return url;
}

const yearOf = (releaseDate?: string): string | null => releaseDate?.match(/^(\d{4})/)?.[1] ?? null;

/* eslint-disable @typescript-eslint/no-explicit-any */
function mapCard(c: any): TcgCard | null {
  const image = c?.images?.large ?? c?.images?.small;
  if (!image) return null;
  return {
    id: String(c.id),
    name: String(c.name ?? ''),
    number: c.number ?? null,
    rarity: c.rarity ?? null,
    set: c.set?.name === 'Base' ? 'Base Set' : (c.set?.name ?? null), // the API calls the 1999 set just "Base"
    year: yearOf(c.set?.releaseDate),
    image,
    thumb: c.images?.small ?? image,
    printedTotal: c.set?.printedTotal ?? null,
    stage: c.subtypes?.[0] ?? null,
    types: Array.isArray(c.types) ? c.types.map(String) : [],
    hp: c.hp ?? null,
    artist: c.artist ?? null,
  };
}

/**
 * GET the TCG API as JSON. It intermittently answers with an HTML error page or a
 * 5xx, so retry a couple of times. Returns null when it never gave JSON; 404 → status only.
 */
async function tcgJson(url: string): Promise<{ status: number; json: any } | null> {
  // ponytail: ~half of calls fail some days; 5 tries ≈ 3% miss. Cache harder if it gets worse.
  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      const res = await fetch(url, { headers: apiHeaders, signal: AbortSignal.timeout(15_000) });
      if (res.status === 404) return { status: 404, json: null };
      if (res.ok) return { status: res.status, json: await res.json() };
    } catch {
      /* HTML instead of JSON, timeout, network — retry */
    }
    await new Promise((r) => setTimeout(r, 400 * (attempt + 1)));
  }
  return null;
}

/** Search real TCG cards by (partial) name, newest sets first. */
export async function searchCards(rawName: string, limit = 24): Promise<TcgCard[]> {
  const name = rawName.trim().toLowerCase().replace(/[^a-z0-9 .'-]/g, '').slice(0, 40);
  if (name.length < 2) return [];
  const cached = searchCache.get(name);
  if (cached && Date.now() - cached.at < TTL) return cached.cards;

  const q = encodeURIComponent(`name:"${name}*"`);
  const url = `${API}?q=${q}&pageSize=${limit}&orderBy=-set.releaseDate&select=id,name,number,rarity,set,images`;
  const got = await tcgJson(url);
  if (!got?.json) return cached?.cards ?? [];
  const cards = ((got.json as { data?: any[] }).data ?? []).map(mapCard).filter((c): c is TcgCard => !!c);
  if (cards.length) searchCache.set(name, { at: Date.now(), cards }); // the API sometimes answers empty under load
  // a buy follows a search, so remember each card: the buy then needs no second (flaky) API call
  for (const c of cards) byIdCache.set(c.id.toLowerCase(), { at: Date.now(), card: c });
  return cards;
}
/** One real TCG card by its id (e.g. "base1-4"); null if unknown. */
export async function getCardById(rawId: string): Promise<TcgCard | null> {
  const id = rawId.trim().toLowerCase();
  if (!/^[a-z0-9.]+-[a-z0-9.]+$/.test(id) || id.length > 40) return null;
  const hit = byIdCache.get(id);
  if (hit && Date.now() - hit.at < TTL) return hit.card;
  const got = await tcgJson(`${API}/${encodeURIComponent(id)}?select=id,name,number,rarity,set,images`);
  if (!got) return hit?.card ?? null;
  const card = got.status === 404 ? null : mapCard((got.json as { data?: unknown }).data);
  byIdCache.set(id, { at: Date.now(), card });
  return card;
}

export interface BrowseResult {
  cards: TcgCard[];
  page: number;
  hasMore: boolean;
  totalCount: number;
  /** api.pokemontcg.io failed and nothing was cached: not "no matches", so don't cache it */
  unavailable?: boolean;
}

/** Filter pills on the Pokédex → a Lucene `q` fragment for api.pokemontcg.io. */
const FILTER_Q: Record<string, string> = {
  all: '',
  mega: 'subtypes:mega',
  ex: 'subtypes:ex',
  special: '(rarity:"Special Illustration Rare" OR rarity:"Illustration Rare")',
  vmax: 'subtypes:vmax',
};

const browseCache = new Map<string, { at: number; result: BrowseResult }>();
const BROWSE_TTL = 1000 * 60 * 30; // 30m

/**
 * Public, paginated TCG card browse for the Pokédex. Supports a free-text name
 * query and a filter pill, newest sets first. Cached in-process + Redis so the
 * upstream API is hit at most once per (query, filter, page).
 */
export async function browseCards(opts: {
  q?: string;
  filter?: string;
  page?: number;
  pageSize?: number;
}): Promise<BrowseResult> {
  const page = Math.max(1, Math.min(200, Math.floor(opts.page ?? 1)));
  const pageSize = Math.max(1, Math.min(36, Math.floor(opts.pageSize ?? 24)));
  const name = (opts.q ?? '').trim().toLowerCase().replace(/[^a-z0-9 .'-]/g, '').slice(0, 40);
  const filter = opts.filter && FILTER_Q[opts.filter] !== undefined ? opts.filter : 'all';

  // v3 = adds stage/types/hp/artist (bumped so cached pages without them aren't served).
  const cacheKey = `v3|${name}|${filter}|${page}|${pageSize}`;
  const cached = browseCache.get(cacheKey);
  if (cached && Date.now() - cached.at < BROWSE_TTL) return cached.result;
  const redisKey = `tcgbrowse:${cacheKey}`;
  try {
    const hit = await getRedis().get(redisKey);
    if (hit) {
      const result = JSON.parse(hit) as BrowseResult;
      browseCache.set(cacheKey, { at: Date.now(), result });
      return result;
    }
  } catch {
    /* redis optional */
  }

  const parts: string[] = [];
  if (name.length >= 1) parts.push(`name:"${name}*"`);
  if (FILTER_Q[filter]) parts.push(FILTER_Q[filter]);
  // Restrict to real Pokémon cards (not Trainer/Energy) so the grid stays on-brand.
  parts.push('supertype:pokemon');
  const q = encodeURIComponent(parts.join(' '));
  // Chronological: oldest sets first (Base Set 1999 → newest), then card number.
  const url =
    `${API}?q=${q}&page=${page}&pageSize=${pageSize}` +
    `&orderBy=set.releaseDate,number&select=id,name,number,rarity,set,images,subtypes,types,hp,artist`;

  // ponytail: the upstream answers ~half of requests with a 500/502 (measured), so 4 tries with a short
  // backoff (~6% still fail, then the page offers "Try again"); set POKEMONTCG_API_KEY for its higher limits
  for (let attempt = 0; attempt < 4; attempt++) {
    if (attempt) await new Promise((r) => setTimeout(r, 250 * attempt));
    try {
      const res = await fetch(url, { headers: apiHeaders, signal: AbortSignal.timeout(6_000) });
      if (!res.ok) continue;
      const json = (await res.json()) as { data?: any[]; totalCount?: number };
      const cards = (json.data ?? []).map(mapCard).filter((c): c is TcgCard => !!c);
      const totalCount = Number(json.totalCount ?? 0);
      const result: BrowseResult = { cards, page, hasMore: page * pageSize < totalCount, totalCount };
      browseCache.set(cacheKey, { at: Date.now(), result });
      try {
        await getRedis().set(redisKey, JSON.stringify(result), 'EX', 60 * 60 * 24 * 7); // card data changes rarely; the upstream often doesn't answer
      } catch {
        /* redis optional */
      }
      return result;
    } catch {
      /* network error: try again */
    }
  }
  // still down: a stale page beats an error, and an error beats a false "no cards found"
  return cached?.result ?? { cards: [], page, hasMore: false, totalCount: 0, unavailable: true };
}

/**
 * Resolve a single representative card scan for a species/card name. Returns the
 * lightweight (small) image so collection tiles load fast. Cached in-process and
 * in Redis (survives restarts) so the collection never re-hits the API.
 */
export async function resolveCardImage(query: string): Promise<string | null> {
  const key = query.trim().toLowerCase();
  if (key.length < 2) return null;
  if (imageCache.has(key)) return imageCache.get(key) ?? null;

  try {
    const cached = await getRedis().get(REDIS_IMG_PREFIX + key);
    if (cached != null) {
      const v = cached === '' ? null : cached;
      imageCache.set(key, v);
      return v;
    }
  } catch {
    /* redis optional */
  }

  const cards = await searchCards(key, 1);
  const img = cards[0]?.thumb ?? null; // small scan = fast tiles
  imageCache.set(key, img);
  try {
    await getRedis().set(REDIS_IMG_PREFIX + key, img ?? '', 'EX', REDIS_IMG_TTL);
  } catch {
    /* redis optional */
  }
  return img;
}
