'use client';

import type { CollectionCard, UnsupportedAsset } from '@battler/das';
import type { BattleProfile, Negotiation } from '@battler/core';
import type { ActivityEvent, BattleRecord } from '@battler/repositories';

/**
 * Sessions are per wallet: each wallet that signs in keeps its own token, and the app acts as
 * one wallet at a time (the one connected, else the last one used). Switching wallets switches
 * sessions; it never shows one wallet's data under another.
 */
const TOKENS_KEY = 'battler_tokens'; // { walletPubkey: jwt }
const ACTIVE_KEY = 'battler_wallet';

function readTokens(): Record<string, string> {
  try {
    return JSON.parse(window.localStorage.getItem(TOKENS_KEY) ?? '{}') as Record<string, string>;
  } catch {
    return {};
  }
}

function expired(jwt: string): boolean {
  try {
    const { exp } = JSON.parse(atob(jwt.split('.')[1]!.replace(/-/g, '+').replace(/_/g, '/'))) as { exp?: number };
    return !!exp && exp * 1000 < Date.now();
  } catch {
    return true;
  }
}

/** The wallet the app is acting as. */
export function activeWallet(): string | null {
  return typeof window === 'undefined' ? null : window.localStorage.getItem(ACTIVE_KEY);
}
export function setActiveWallet(pubkey: string): void {
  window.localStorage.setItem(ACTIVE_KEY, pubkey);
}
/** The active wallet's token, if it has an unexpired one. */
export function getToken(): string | null {
  if (typeof window === 'undefined') return null;
  const w = activeWallet();
  const t = w ? readTokens()[w] : undefined;
  return t && !expired(t) ? t : null;
}
export function setToken(pubkey: string, token: string): void {
  window.localStorage.setItem(TOKENS_KEY, JSON.stringify({ ...readTokens(), [pubkey]: token }));
  setActiveWallet(pubkey);
}
/** Forget the active wallet's token (sign-out or a 401). */
export function clearToken(): void {
  const w = activeWallet();
  if (!w) return;
  const rest = readTokens();
  delete rest[w];
  window.localStorage.setItem(TOKENS_KEY, JSON.stringify(rest));
}

async function api<T>(path: string, init: RequestInit = {}, timeoutMs = 20_000): Promise<T> {
  const token = getToken();
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(path, {
      ...init,
      signal: ctrl.signal,
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(init.headers ?? {}),
      },
    });
    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      const err = (body as { error?: string }).error;
      if (res.status === 401 && token) {
        clearToken();
        if (typeof window !== 'undefined') window.dispatchEvent(new Event('session-expired'));
        throw new Error('Your session expired — please sign in again.');
      }
      const isLocal =
        typeof window !== 'undefined' &&
        (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1');
      const hint =
        res.status === 500 && !err
          ? isLocal
            ? 'Backend offline — start Postgres with `pnpm dev:postgres` (Redis is optional), then refresh.'
            : 'Backend offline — DATABASE_URL must point to hosted Postgres on Vercel (Neon/Supabase). Run db/schema.sql once, redeploy, then refresh.'
          : err ?? `Request failed: ${res.status}`;
      throw new Error(hint);
    }
    return res.json() as Promise<T>;
  } catch (e) {
    if (e instanceof Error && e.name === 'AbortError') {
      throw new Error('Request timed out — check that Postgres and Redis are running, then try again.');
    }
    throw e;
  } finally {
    clearTimeout(timer);
  }
}

export interface AssetsResponse {
  cards: CollectionCard[];
  profiles: Record<string, BattleProfile>;
  /** Other wallet assets that can't battle — shown in the Not-supported column. */
  unsupported: UnsupportedAsset[];
}

export type { UnsupportedAsset };

export type DasNetwork = 'devnet' | 'mainnet';

export interface DasSettingsResponse {
  mode: DasNetwork;
  cluster: 'mainnet-beta' | 'devnet';
  rpcConfigured: {
    mainnet: boolean;
    devnet: boolean;
    active: boolean;
  };
  canEditMode: boolean;
  /** Deprecated — always null; network is switchable in Settings. */
  lockedMode?: DasNetwork | null;
  supportedCollections: string[];
}

export interface SetSettingsInput {
  mode: DasNetwork;
}

export interface MockCard {
  assetId: string;
  ownerPubkey: string;
  name: string;
  attributes: { trait_type: string; value: string }[];
  image: string | null;
}


export interface AddCardInput {
  name: string;
  rarity?: string;
  grade?: string;
  gradingCompany?: string;
  year?: string;
  set?: string;
  cardNumber?: string;
  image?: string;
}

export interface TcgCard {
  id: string;
  name: string;
  number: string | null;
  rarity: string | null;
  set: string | null;
  year: string | null;
  image: string;
  thumb: string;
}

/** Marketplace card — devnet catalog or mainnet-owned inventory. */
export type { Offer, OfferKind } from '@/lib/market/devnetOffers';
import type { Offer, OfferKind } from '@/lib/market/devnetOffers';
export interface PlayerListing {
  id: string;
  assetId: string;
  seller: string;
  name: string;
  image: string | null;
  priceLamports: number;
  status: 'pending' | 'active' | 'sold' | 'cancelled';
  createdAt: string;
}
export interface MarketSale {
  kind: OfferKind;
  ref: string;
  name: string;
  image: string | null;
  buyer: string;
  seller: string | null;
  assetId: string;
  signature: string;
  lamports: number;
  at?: string;
}

export interface RosterCard {
  mint: string;
  name: string;
  image: string | null;
  speciesId: string | null;
  owner: string | null;
  spark: number[];
  changePct: number;
  listed: boolean;
  priceSol: number | null;
  buyUrl: string;
  explorerUrl: string;
  listingId?: string;
  stockRemaining?: number | null;
  stockTotal?: number | null;
  canBuyInApp?: boolean;
  phygitalsUrl?: string;
  magicEdenUrl?: string;
}

export interface CollectionStats {
  symbol: string;
  floorSol: number | null;
  listedCount: number | null;
  volumeAllSol: number | null;
  avgPrice24hrSol: number | null;
  floorSpark: number[];
  source: 'magiceden' | 'indicative';
  fetchedAt: number;
}

export const apiClient = {
  nonce: (pubkey: string) =>
    api<{ nonce: string; message: string }>(
      `/api/auth/nonce?pubkey=${encodeURIComponent(pubkey)}&domain=${encodeURIComponent(window.location.host)}`,
    ),
  verify: (body: { pubkey: string; message: string; signature: string }) =>
    api<{ token: string; pubkey: string }>('/api/auth/verify', { method: 'POST', body: JSON.stringify(body) }),
  network: () =>
    api<{ mode: DasNetwork; cluster: 'mainnet-beta' | 'devnet'; onChain: boolean }>('/api/network'),
  assets: (refresh = false) =>
    api<AssetsResponse>(`/api/game/assets${refresh ? '?refresh=1' : ''}`, {}, refresh ? 90_000 : 12_000),
  getTeam: () => api<{ assetIds: string[] }>('/api/game/team'),
  setTeam: (assetIds: string[]) =>
    api<{ assetIds: string[] }>('/api/game/team', { method: 'PUT', body: JSON.stringify({ assetIds }) }),
  faucet: () => api<{ balance: number }>('/api/game/faucet', { method: 'POST' }),
  balance: () => api<{ pubkey: string; balance: number; rating: number }>('/api/game/balance'),
  challenge: (challengeePubkey: string, wager: unknown) =>
    api<{ challengeId: string; negotiation: Negotiation }>('/api/challenge', {
      method: 'POST',
      body: JSON.stringify({ challengeePubkey, wager }),
    }),
  pendingChallenges: () => api<{ challenges: Negotiation[] }>('/api/challenge'),
  getSettings: () => api<DasSettingsResponse>('/api/settings'),
  setSettings: (input: SetSettingsInput) =>
    api<DasSettingsResponse>('/api/settings', {
      method: 'PUT',
      body: JSON.stringify(input),
    }),
  testSettings: (input: { mode: DasNetwork }) =>
    api<{ ok: boolean; latencyMs: number; sampleAssets?: number; error?: string; mode: DasNetwork; endpoint: string }>(
      '/api/settings/test',
      { method: 'POST', body: JSON.stringify(input) },
    ),
  listMockCards: () => api<{ cards: MockCard[] }>('/api/game/mock-card'),
  addMockCard: (input: AddCardInput) =>
    api<{ card: MockCard; playable: boolean; speciesId: string | null; parseFailReason?: string }>(
      '/api/game/mock-card',
      { method: 'POST', body: JSON.stringify(input) },
    ),
  deleteMockCard: (assetId: string) =>
    api<{ ok: boolean }>(`/api/game/mock-card?assetId=${encodeURIComponent(assetId)}`, {
      method: 'DELETE',
    }),
  tcgSearch: (q: string) => api<{ cards: TcgCard[] }>(`/api/tcg/search?q=${encodeURIComponent(q)}`),
  marketList: (page = 1) =>
    api<{ page: number; cluster: string; cards: RosterCard[]; listedCount: number; marketMode: 'devnet' | 'mainnet-owned' }>(
      `/api/market/list?page=${page}`,
    ),
  marketStats: () => api<CollectionStats>('/api/market/stats'),
  devnetBuyTx: (listingId: string) =>
    api<{ txBase64: string; versioned: boolean; priceLamports: number; priceSol: number; listingId: string; listingName: string; assetId: string }>(
      '/api/market/devnet-buy',
      { method: 'POST', body: JSON.stringify({ listingId }) },
    ),
  devnetBuyConfirm: (listingId: string, signature: string, assetId: string) =>
    api<{ assetId: string; name: string; stockRemaining: number }>(
      '/api/market/devnet-confirm',
      { method: 'POST', body: JSON.stringify({ listingId, signature, assetId }) },
    ),
  // ---- devnet card market: house prints + player listings ----
  marketOffers: (q: string) => api<{ offers: Offer[]; sales: MarketSale[] }>(`/api/market/offers?q=${encodeURIComponent(q)}`),
  offerBuyTx: (kind: OfferKind, ref: string) =>
    api<{ txBase64: string; assetId: string; offer: Offer }>('/api/market/offer-buy', {
      method: 'POST',
      body: JSON.stringify({ kind, ref }),
    }),
  offerBuyConfirm: (kind: OfferKind, ref: string, signature: string, assetId: string) =>
    api<{ assetId: string; name: string; lamports: number }>(
      '/api/market/offer-buy',
      { method: 'POST', body: JSON.stringify({ kind, ref, signature, assetId }) },
      60_000,
    ),
  myListings: () => api<{ listings: PlayerListing[] }>('/api/market/listings'),
  listCardTx: (assetId: string, priceSol: number) =>
    api<{ listing: PlayerListing; txBase64: string }>('/api/market/listings', {
      method: 'POST',
      body: JSON.stringify({ action: 'list', assetId, priceSol }),
    }),
  activateListing: (id: string) =>
    api<{ listing: PlayerListing }>('/api/market/listings', { method: 'POST', body: JSON.stringify({ action: 'activate', id }) }, 60_000),
  cancelListing: (id: string) =>
    api<{ returnSignature: string | null }>('/api/market/listings', { method: 'POST', body: JSON.stringify({ action: 'cancel', id }) }, 60_000),
  marketBuyTx: (mint: string) =>
    api<{ txBase64: string; versioned: boolean; price: number }>('/api/market/buy-tx', {
      method: 'POST',
      body: JSON.stringify({ mint }),
    }),
  // ---- profile / username / friends ----
  getProfile: () => api<{ pubkey: string; username: string | null; rating: number; account: Account | null }>('/api/profile'),
  /** The dashboard's battle record and latest battles, market buys and sales, and Wonder Trades. */
  activity: () => api<{ record: BattleRecord; events: ActivityEvent[] }>('/api/activity'),
  setUsername: (username: string) =>
    api<{ ok: boolean; username: string }>('/api/profile', { method: 'POST', body: JSON.stringify({ username }) }),
  /** Edit the account; `onboard` finishes sign-up (needs a username) and sends the welcome email. */
  updateAccount: (body: { username?: string; displayName?: string | null; emailBattles?: boolean; emailPayouts?: boolean; onboard?: boolean }) =>
    api<{ ok: boolean; username: string | null; account: Account | null }>('/api/profile', { method: 'POST', body: JSON.stringify(body) }),
  /** Swap a Privy sign-in (access + identity token) for the app's session for the user's Solana wallet. */
  privyLogin: (body: { accessToken: string; identityToken: string; wallet?: string }) =>
    api<{ token: string; pubkey: string; onboarded: boolean }>('/api/auth/privy', { method: 'POST', body: JSON.stringify(body) }),
  searchUsers: (q: string) =>
    api<{ users: PublicUser[] }>(`/api/users/search?q=${encodeURIComponent(q)}`),
  /** Resolve one trainer by pubkey (VS panel display). */
  getUser: (pubkey: string) =>
    api<{ users: PublicUser[] }>(`/api/users/search?pk=${encodeURIComponent(pubkey)}`).then((r) => r.users[0] ?? null),
  listFriends: () => api<{ friends: FriendItem[] }>('/api/friends'),
  addFriend: (input: { pubkey?: string; username?: string }) =>
    api<{ ok: boolean; friend: FriendItem }>('/api/friends', { method: 'POST', body: JSON.stringify(input) }),
  removeFriend: (pubkey: string) =>
    api<{ ok: boolean }>(`/api/friends?pubkey=${encodeURIComponent(pubkey)}`, { method: 'DELETE' }),
};

/** The profile behind a wallet (see repositories/users.ts Account). */
export interface Account {
  pubkey: string;
  privyUserId: string | null;
  email: string | null;
  displayName: string | null;
  emailBattles: boolean;
  emailPayouts: boolean;
  onboardedAt: string | null;
  createdAt: string;
  lastLoginAt: string;
}

export interface PublicUser {
  pubkey: string;
  username: string | null;
  rating: number;
}
export interface FriendItem extends PublicUser {
  addedAt?: string;
}
