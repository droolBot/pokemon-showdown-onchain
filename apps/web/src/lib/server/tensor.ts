/**
 * Tensor marketplace buy integration (server-side). Modeled on the Tensor API
 * (https://docs.tensor.trade). Reading a collection/listing is keyless; building
 * the actual buy transaction requires a `TENSOR_API_KEY`. The returned
 * transaction is signed by the treasury/buyer wallet, so the real card NFT is
 * transferred to the escrow — we never custody the buyer's funds.
 *
 * Endpoints are the documented Tensor v1 paths; confirm against current docs
 * before mainnet use. More card suppliers (Beezie, Rarible, Courtyard) will be
 * wired here as additional `CardSupplier` buy routes.
 */
import { loadServerConfig } from '@battler/server-kit';

const TENSOR_API = 'https://api.tensor.trade/v1';

export interface TensorListing {
  mint: string;
  name: string;
  priceUsd: number;
  seller?: string;
}

async function tensorFetch(path: string, withKey = false): Promise<Response> {
  const cfg = loadServerConfig();
  const headers: Record<string, string> = { Accept: 'application/json' };
  const key = process.env.TENSOR_API_KEY ?? cfg.magicEdenApiKey; // reuse slot until dedicated key
  if (withKey && key) headers.Authorization = `Bearer ${key}`;
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 12_000);
  return fetch(`${TENSOR_API}${path}`, { headers, signal: ctrl.signal }).finally(() => clearTimeout(t));
}

/** Best active Tensor listing for a mint, or null. */
export async function getTensorListing(mint: string): Promise<TensorListing | null> {
  try {
    const res = await tensorFetch(`/mint/${encodeURIComponent(mint)}/listings`);
    if (!res.ok) return null;
    const rows = (await res.json()) as Array<{ mint?: string; price?: number; seller?: string; name?: string }>;
    const best = rows
      .filter((r) => typeof r.price === 'number')
      .sort((a, b) => (a.price ?? 0) - (b.price ?? 0))[0];
    if (!best) return null;
    return {
      mint: String(best.mint ?? mint),
      name: String(best.name ?? `Card ${mint.slice(0, 6)}`),
      priceUsd: best.price ?? 0,
      seller: best.seller,
    };
  } catch {
    return null;
  }
}

export interface TensorBuyTxResult {
  /** base64 transaction for the treasury/buyer wallet to sign. */
  txBase64: string;
  versioned: boolean;
  price: number;
}

/**
 * Build a Tensor buy transaction for `mint`, payable by `buyer`. Throws a
 * tagged Error on known failure modes so the route can map them to clean HTTP
 * statuses.
 */
export async function buildTensorBuyTx(mint: string, buyer: string): Promise<TensorBuyTxResult> {
  const key = process.env.TENSOR_API_KEY;
  if (!key) throw Object.assign(new Error('Tensor API key not configured (TENSOR_API_KEY)'), { code: 'no_key' });
  const listing = await getTensorListing(mint);
  if (!listing) throw Object.assign(new Error('This card is not currently listed on Tensor'), { code: 'not_listed' });

  const res = await tensorFetch(
    `/marketplace/buy?buyer=${encodeURIComponent(buyer)}&mint=${encodeURIComponent(mint)}&price=${listing.priceUsd}`,
    true,
  );
  if (res.status === 401) throw Object.assign(new Error('Tensor rejected the API key'), { code: 'bad_key' });
  if (!res.ok) throw Object.assign(new Error(`Tensor buy failed (HTTP ${res.status})`), { code: 'tensor_error' });

  const json = (await res.json()) as { tx?: string; v0?: { tx?: string } };
  const txBase64 = json.v0?.tx ?? json.tx;
  if (!txBase64) throw Object.assign(new Error('Tensor returned no transaction'), { code: 'tensor_error' });
  return { txBase64, versioned: !!json.v0, price: listing.priceUsd };
}
