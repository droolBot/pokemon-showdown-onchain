import { NextResponse, type NextRequest } from 'next/server';
import { loadServerConfig } from '@battler/server-kit';
import { enforceRateLimit } from '@/lib/server/ratelimit';
import { createDasProvider } from '@battler/das';
import { collectionOf } from '@battler/core';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const PUBLIC_FALLBACK: Record<'mainnet' | 'devnet', string> = {
  mainnet: 'https://api.mainnet-beta.solana.com',
  devnet: 'https://api.devnet.solana.com',
};

/**
 * GET /api/mechanics/gate?wallet=&cluster= — card-NFT holder gate.
 *
 * Reads the wallet's cNFTs via DAS (server-side Helius key) and checks whether
 * the wallet holds a Pokémon card NFT from the configured Phygitals collection
 * (NEXT_PUBLIC_PHYGITITALS_COLLECTION_MINT / server supportedCollections). The
 * gate is REAL card-NFT ownership — not SV151 token balance. Returns an
 * eligibility badge + the matched cards.
 */
export async function GET(req: NextRequest) {
  const limited = await enforceRateLimit(req, 'mech-gate', 20, 60_000);
  if (limited) return limited;

  const wallet = req.nextUrl.searchParams.get('wallet');
  const cluster = req.nextUrl.searchParams.get('cluster') === 'devnet' ? 'devnet' : 'mainnet';
  if (!wallet) return NextResponse.json({ error: 'wallet required' }, { status: 400 });

  const cfg = loadServerConfig();
  const rpc = (cluster === 'devnet' ? cfg.heliusDevnetRpcUrl : cfg.heliusRpcUrl) || PUBLIC_FALLBACK[cluster];
  const collectionMint =
    process.env.NEXT_PUBLIC_PHYGITALS_COLLECTION_MINT ?? 'BSG6DyEihFFtfvxtL9mKYsvTwiZXB1rq5gARMTJC2xAM';

  try {
    const provider = createDasProvider({ rpcUrl: rpc });
    const assets = await provider.getAssetsByOwner(wallet);
    const matched = assets.filter(
      (a) => collectionOf(a) === collectionMint || cfg.supportedCollections.has(collectionOf(a) ?? ''),
    );
    const eligible = matched.length > 0;
    const cards = matched.slice(0, 10).map((a) => ({
      assetId: a.id,
      name: a.content?.metadata?.name ?? '',
      collection: collectionOf(a),
    }));
    return NextResponse.json({ wallet, eligible, cards });
  } catch (e) {
    return NextResponse.json(
      { wallet, eligible: false, cards: [], error: e instanceof Error ? e.message : 'gate check failed' },
      { status: 200 },
    );
  }
}
