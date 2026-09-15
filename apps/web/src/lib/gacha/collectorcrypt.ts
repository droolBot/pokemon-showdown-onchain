/**
 * Collector Crypt Gacha API client.
 *
 * Collector Crypt tokenizes graded physical Pokémon cards as redeemable Solana
 * NFTs and exposes a partner Gacha API (https://docs.collectorcrypt.com/gacha/api).
 * Every request needs an `x-api-key` header — that key is held **server-side** by
 * the `/api/gacha/*` routes; this client only talks to our own same-origin proxy
 * so the key never reaches the browser bundle.
 *
 * Flow (server-side, on behalf of a player's Solana wallet):
 *   1. generatePack  → partially-signed USDC transfer tx + `memo` id
 *   2. submitTransaction → broadcast (player signs the USDC transfer)
 *   3. openPack     → server VRF roll → NFT transfer to player → metadata
 *   4. buyback (optional) → sell the won NFT back for USDC within 72h
 */

export type CollectorCryptCluster = 'mainnet' | 'devnet';
export type PackType = 'pokemon_50' | 'pokemon_100' | 'pokemon_250';

const BASE: Record<CollectorCryptCluster, string> = {
  mainnet: 'https://gacha.collectorcrypt.com',
  devnet: 'https://dev-gacha.collectorcrypt.com',
};

/** Server-side direct client (uses the raw `x-api-key`). Server routes only. */
export class CollectorCryptServerClient {
  private readonly baseUrl: string;
  constructor(
    private readonly apiKey: string,
    cluster: CollectorCryptCluster = 'mainnet',
  ) {
    this.baseUrl = BASE[cluster];
  }

  private async post(path: string, body: unknown): Promise<unknown> {
    const res = await fetch(`${this.baseUrl}${path}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-api-key': this.apiKey },
      body: JSON.stringify(body),
    });
    if (!res.ok) throw new Error(`CollectorCrypt ${path} → ${res.status}: ${await res.text()}`);
    return res.json();
  }

  async getMachines(): Promise<unknown> {
    const res = await fetch(`${this.baseUrl}/api/machines`, {
      headers: { 'x-api-key': this.apiKey },
    });
    if (!res.ok) throw new Error(`CollectorCrypt machines → ${res.status}`);
    return res.json();
  }

  generatePack(playerAddress: string, packType: PackType): Promise<unknown> {
    return this.post('/api/generatePack', { playerAddress, packType });
  }

  submitTransaction(signedTx: string): Promise<unknown> {
    return this.post('/api/submitTransaction', { tx: signedTx });
  }

  openPack(memo: string): Promise<unknown> {
    return this.post('/api/openPack', { memo });
  }

  buyback(memo: string): Promise<unknown> {
    return this.post('/api/buyback', { memo });
  }
}

/**
 * Browser-side client. Talks to our same-origin `/api/gacha/*` proxy so the
 * `x-api-key` stays server-side. The browser only ever sees the proxy responses.
 */
export const collectorCryptBrowser = {
  async generatePack(playerAddress: string, packType: PackType): Promise<GeneratePackResponse> {
    const r = await fetch('/api/gacha/generate-pack', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ playerAddress, packType }),
    });
    if (!r.ok) throw new Error(`generate-pack failed: ${await r.text()}`);
    return r.json();
  },
  async openPack(memo: string): Promise<OpenPackResponse> {
    const r = await fetch('/api/gacha/open-pack', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ memo }),
    });
    if (!r.ok) throw new Error(`open-pack failed: ${await r.text()}`);
    return r.json();
  },
  async machines(): Promise<MachineInfo[]> {
    const r = await fetch('/api/gacha/machines');
    if (!r.ok) throw new Error(`machines failed: ${await r.text()}`);
    const data = (await r.json()) as { machines: MachineInfo[] };
    return data.machines;
  },
};

export interface GeneratePackResponse {
  /** Partially-signed USDC transfer tx (base64 or base58 — server passes through). */
  transaction: string;
  /** Encoding hint from the server. */
  encoding?: 'base64' | 'base58';
  /** Collector Crypt memo id used to open the pack after the tx lands. */
  memo: string;
  packType: PackType;
  priceUsdc: number;
}

export interface OpenPackResponse {
  memo: string;
  /** Prize tier label (e.g. "Common", "Rare", "Holo"). */
  tier: string;
  /** Mint of the won NFT (Metaplex). */
  nftMint?: string;
  /** Off-chain metadata URI for the won NFT. */
  nftUri?: string;
  /** Optional USDC buyback value, if the player sells back. */
  buybackUsdc?: number;
}

export interface MachineInfo {
  id: string;
  name: string;
  packType: PackType;
  priceUsdc: number;
  /** Live per-tier odds (0..1). */
  odds: { tier: string; probability: number }[];
}
