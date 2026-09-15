/**
 * Phygitals cNFT integration — read + transfer real Pokémon card cNFTs.
 *
 * Phygitals tokenizes graded physical Pokémon cards as Bubblegum compressed NFTs
 * (cNFTs). There is no public mint API, so we use Phygitals cNFTs as **prizes
 * sourced from the launcher's / launchpad's wallet**: read them via DAS
 * (`@battler/das`), and transfer them with a Bubblegum `transfer` instruction
 * built from a DAS Merkle proof — modeled on
 * github.com/solana-developers/compressed-nfts/scripts/transferNFT.ts.
 *
 * The Merkle proof is fetched server-side (Helius DAS `getAssetProof`, key held
 * server-side) via `/api/launch/asset-proof`, so the browser never needs a
 * DAS-supporting RPC or the Helius key.
 */
import { PublicKey as Web3PublicKey } from '@solana/web3.js';
import bs58 from 'bs58';
import { createUmi } from '@metaplex-foundation/umi-bundle-defaults';
import { type Umi, type PublicKey } from '@metaplex-foundation/umi';
import { walletAdapterIdentity, type WalletAdapter } from '@metaplex-foundation/umi-signer-wallet-adapters';
import { transfer } from '@metaplex-foundation/mpl-bubblegum';
import { createDasProvider, type DasProvider } from '@battler/das';
import { collectionOf, imageOf, nameOf, type DasAsset } from '@battler/core';

/** Verified Phygitals collection mint (override via env). */
export const PHYGITALS_COLLECTION_MINT =
  process.env.NEXT_PUBLIC_PHYGITALS_COLLECTION_MINT ?? 'BSG6DyEihFFtfvxtL9mKYsvTwiZXB1rq5gARMTJC2xAM';

/** A DAS Merkle proof for a cNFT, as returned by the server route. */
export interface PhygitalsProof {
  assetId: string;
  leafOwner: string;
  tree: string;
  root: string; // base58 32 bytes
  dataHash: string; // base58 32 bytes
  creatorHash: string; // base58 32 bytes
  nonce: number;
  index: number;
  proof: string[]; // base58 canopy nodes
}

/** A Phygitals card ready to be picked as a prize / escrowed. */
export interface PhygitalsCard {
  assetId: string;
  name: string;
  image: string | undefined;
  collection: string | undefined;
  tree: string | undefined;
  leafOwner: string | undefined;
}

/** Convert a DasAsset to the slim card view used by the UI. */
export function toPhygitalsCard(asset: DasAsset): PhygitalsCard {
  return {
    assetId: asset.id,
    name: nameOf(asset),
    image: imageOf(asset),
    collection: collectionOf(asset),
    tree: asset.compression?.tree,
    leafOwner: asset.ownership?.owner,
  };
}

/** List Phygitals cNFTs owned by a wallet (DAS read, server-side Helius key). */
export async function listPhygitalsCards(
  owner: string,
  opts: { rpcUrl?: string; useMock?: boolean } = {},
): Promise<PhygitalsCard[]> {
  const provider = createDasProvider({ useMock: opts.useMock, rpcUrl: opts.rpcUrl });
  const assets = await provider.getAssetsByOwner(owner);
  return assets
    .filter((a) => collectionOf(a) === PHYGITALS_COLLECTION_MINT)
    .map(toPhygitalsCard);
}

/** Fetch a cNFT Merkle proof via the same-origin server route (Helius DAS). */
export async function fetchPhygitalsProof(assetId: string): Promise<PhygitalsProof> {
  const r = await fetch('/api/launch/asset-proof', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ assetId }),
  });
  if (!r.ok) throw new Error(`asset-proof failed: ${await r.text()}`);
  return r.json();
}

/** base58 → Uint8Array (32 bytes for hashes, variable for proof nodes). */
function b58(input: string): Uint8Array {
  return new Uint8Array(bs58.decode(input));
}

/**
 * Build a Bubblegum `transfer` TransactionBuilder for a Phygitals cNFT.
 *
 * The caller submits it via `builder.sendAndConfirm(umi)` (the umi instance is
 * wired with `walletAdapterIdentity`, so the connected wallet signs). Requires
 * the leaf owner to be the connected wallet.
 */
export function buildPhygitalsTransfer(
  rpc: string,
  wallet: WalletAdapter,
  proof: PhygitalsProof,
  newOwner: string,
): { umi: Umi; builder: ReturnType<typeof transfer> } {
  const umi = createUmi(rpc).use(walletAdapterIdentity(wallet));
  const builder = transfer(umi, {
    leafOwner: proof.leafOwner as PublicKey,
    newLeafOwner: newOwner as PublicKey,
    merkleTree: proof.tree as PublicKey,
    root: b58(proof.root),
    dataHash: b58(proof.dataHash),
    creatorHash: b58(proof.creatorHash),
    nonce: proof.nonce,
    index: proof.index,
    proof: proof.proof.map((p) => p as PublicKey),
  });
  return { umi, builder };
}

/** Convenience: a web3.js PublicKey for the collection mint (for ATA/PDA work). */
export function phygitalsCollectionKey(): Web3PublicKey {
  return new Web3PublicKey(PHYGITALS_COLLECTION_MINT);
}

export type { DasProvider };
