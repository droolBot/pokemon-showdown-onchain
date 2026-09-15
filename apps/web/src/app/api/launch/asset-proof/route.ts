import { NextResponse, type NextRequest } from 'next/server';
import { loadServerConfig } from '@battler/server-kit';
import { enforceRateLimit } from '@/lib/server/ratelimit';
import type { PhygitalsProof } from '@/lib/gacha/phygitals';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const PUBLIC_FALLBACK: Record<'mainnet' | 'devnet', string> = {
  mainnet: 'https://api.mainnet-beta.solana.com',
  devnet: 'https://api.devnet.solana.com',
};

interface DasAssetProofResponse {
  root: string;
  tree_id: string;
  proof: string[];
  node_index?: number;
  leaf?: string;
  hash?: string;
  data_hash?: string;
  creator_hash?: string;
  compression?: { leaf_id?: number; seq?: number };
  ownership?: { leaf_owner?: string; leaf_delegate?: string };
}

/**
 * POST /api/launch/asset-proof — proxy a Helius DAS `getAssetProof` call so the
 * browser can build a Bubblegum `transfer` for a Phygitals cNFT without needing
 * a DAS-supporting RPC or the Helius key (held server-side). Returns the proof
 * fields in the shape `buildPhygitalsTransfer` consumes.
 */
export async function POST(req: NextRequest) {
  const limited = await enforceRateLimit(req, 'asset-proof', 20, 60_000);
  if (limited) return limited;

  const cluster = req.nextUrl.searchParams.get('cluster') === 'devnet' ? 'devnet' : 'mainnet';
  const cfg = loadServerConfig();
  const rpc = (cluster === 'devnet' ? cfg.heliusDevnetRpcUrl : cfg.heliusRpcUrl) || PUBLIC_FALLBACK[cluster];

  let body: { assetId?: string };
  try {
    body = (await req.json()) as { assetId?: string };
  } catch {
    return NextResponse.json({ error: 'invalid JSON' }, { status: 400 });
  }
  if (!body.assetId) return NextResponse.json({ error: 'assetId required' }, { status: 400 });

  try {
    const r = await fetch(rpc, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'getAssetProof', params: { id: body.assetId } }),
    });
    if (!r.ok) return NextResponse.json({ error: `DAS RPC ${r.status}` }, { status: 502 });
    const json = (await r.json()) as { result?: DasAssetProofResponse; error?: { message?: string } };
    if (json.error) return NextResponse.json({ error: json.error.message ?? 'DAS error' }, { status: 502 });
    const p = json.result;
    if (!p) return NextResponse.json({ error: 'no proof' }, { status: 404 });

    const proof: PhygitalsProof = {
      assetId: body.assetId,
      leafOwner: p.ownership?.leaf_owner ?? p.leaf ?? '',
      tree: p.tree_id,
      root: p.root,
      dataHash: p.data_hash ?? p.hash ?? '',
      creatorHash: p.creator_hash ?? '',
      nonce: p.compression?.seq ?? 0,
      index: p.node_index ?? p.compression?.leaf_id ?? 0,
      proof: p.proof ?? [],
    };
    return NextResponse.json(proof);
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : 'asset-proof failed' }, { status: 502 });
  }
}
