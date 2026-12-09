/**
 * Devnet card marketplace (server side). See lib/market/devnetOffers.ts for the rules.
 *
 *  - House print: ONE transaction = buyer pays the treasury + the vault (tree
 *    authority of the devnet card tree) mints the card straight to the buyer.
 *  - Player listing: the seller moves the card to that listing's own escrow
 *    address (derived from the vault key + listing id); a buyer's ONE
 *    transaction pays the seller (−2%) + the treasury fee while the escrow hands
 *    the card over. Cancel = the escrow sends it back.
 * The server pre-signs each buy; any change to the transaction voids its
 * signature, so a buyer can only submit exactly what was built.
 *
 * Why a per-listing escrow and not the vault itself: the vault also holds wager
 * stakes and shop stock, so "the vault holds the card" can't prove the seller
 * deposited it for THIS listing. Nothing but this listing ever sends cards to
 * its escrow address, so ownership there is proof.
 */
import { createHash } from 'node:crypto';
import { Connection, Keypair, PublicKey, SystemProgram, Transaction } from '@solana/web3.js';
import { loadServerConfig } from '@battler/server-kit';
import { devnetMarket, type PlayerListing } from '@battler/repositories';
import {
  buildBubblegumMintIx,
  buildBubblegumTransferIx,
  buildCnftDepositTx,
  confirmCnftOwner,
  deriveLeafAssetId,
  getAssetWithProof,
  readTreeNumMinted,
} from '@battler/settlement';
import { loadVaultKeypair } from './vault';
import { getCardById, searchCards, type TcgCard } from './tcg';
import { verifySolTransfer } from './devnetMarket';
import {
  MAX_LIST_LAMPORTS,
  MIN_LIST_LAMPORTS,
  printName,
  printPriceLamports,
  splitSale,
  type Offer,
  type OfferKind,
} from '@/lib/market/devnetOffers';

/** The devnet card tree (created by scripts/devnet-clone-collection.mts; the vault is its authority). */
export const DEVNET_CARD_TREE = new PublicKey(
  process.env.DEVNET_CARD_TREE?.trim() || '4r8x1xffx4ZiepZfWHeXa84mVH1TzLBX612GWKNuy8vB',
);
const CARD_SYMBOL = 'PKMN';
const PUBLIC_ORIGIN = (process.env.PUBLIC_APP_URL?.trim() || 'https://pktcg.vercel.app').replace(/\/$/, '');

type MarketErr = Error & { code: string; status: number };
const fail = (code: string, message: string, status = 400): MarketErr =>
  Object.assign(new Error(message), { code, status });
export const errorStatus = (e: unknown): number => (e as Partial<MarketErr>).status ?? 502;

export function marketContext() {
  const cfg = loadServerConfig();
  const rpcUrl = cfg.heliusDevnetRpcUrl;
  const vault = loadVaultKeypair();
  if (!rpcUrl) throw fail('no_rpc', 'Devnet RPC not configured', 501);
  if (!vault) throw fail('no_vault', 'Vault wallet not configured on the server', 501);
  if (!cfg.treasuryWallet) throw fail('no_treasury', 'Treasury wallet not configured', 501);
  return {
    rpcUrl,
    vault,
    treasury: new PublicKey(cfg.treasuryWallet),
    connection: new Connection(rpcUrl, 'confirmed'),
  };
}

/** The escrow address for one listing: only that listing's deposit ever goes here. */
export function listingEscrow(listingId: string): Keypair {
  const { vault } = marketContext();
  return Keypair.fromSeed(createHash('sha256').update(vault.secretKey).update(`pokemon-market/listing/${listingId}`).digest());
}

export const cardMetaUri = (tcgId: string) => `${PUBLIC_ORIGIN}/api/market/card-meta/${encodeURIComponent(tcgId)}`;

export const printOffer = (c: TcgCard): Offer => ({
  kind: 'print',
  ref: c.id,
  name: printName(c),
  image: c.image,
  priceLamports: printPriceLamports(c.rarity),
  rarity: c.rarity,
});

const listingOffer = (l: PlayerListing): Offer => ({
  kind: 'player',
  ref: l.id,
  name: l.name,
  image: l.image,
  priceLamports: l.priceLamports,
  seller: l.seller,
});

/** Everything on sale for a search: player listings (cheapest first) + a house print of every matching card. */
export async function searchOffers(q: string): Promise<Offer[]> {
  const query = q.trim().slice(0, 40);
  if (query.length < 2) return (await devnetMarket.listActiveListings(undefined, 30)).map(listingOffer);
  const [listings, cards] = await Promise.all([
    devnetMarket.listActiveListings(query, 30).catch(() => [] as PlayerListing[]),
    searchCards(query, 24),
  ]);
  return [...listings.map(listingOffer), ...cards.map(printOffer)];
}

/* ------------------------------- buying ---------------------------------- */

export interface BuiltBuy {
  /** Vault already signed; the buyer signs + sends. */
  tx: Transaction;
  offer: Offer;
  /** The card the buyer gets (a print's id is predicted from the tree's mint count). */
  assetId: string;
}

/** Build the atomic buy for one offer, paid by `buyer`. */
export async function buildOfferBuy(kind: OfferKind, ref: string, buyer: PublicKey): Promise<BuiltBuy> {
  const m = marketContext();
  const tx = new Transaction();
  const signers: Keypair[] = [];
  let offer: Offer;
  let assetId: string;

  if (kind === 'print') {
    const card = await getCardById(ref);
    if (!card) throw fail('not_found', 'Card not found', 404);
    offer = printOffer(card);
    signers.push(m.vault); // tree authority
    assetId = deriveLeafAssetId(DEVNET_CARD_TREE, await readTreeNumMinted(m.connection, DEVNET_CARD_TREE)).toBase58();
    tx.add(
      SystemProgram.transfer({ fromPubkey: buyer, toPubkey: m.treasury, lamports: offer.priceLamports }),
      buildBubblegumMintIx({
        merkleTree: DEVNET_CARD_TREE.toBase58(),
        treeCreator: m.vault.publicKey.toBase58(),
        payer: buyer.toBase58(),
        leafOwner: buyer.toBase58(),
        name: offer.name,
        symbol: CARD_SYMBOL,
        uri: cardMetaUri(card.id),
      }),
    );
  } else {
    const listing = await devnetMarket.getPlayerListing(ref);
    if (!listing || listing.status !== 'active') throw fail('not_found', 'Listing is no longer for sale', 404);
    if (listing.seller === buyer.toBase58()) throw fail('own_listing', 'That is your own listing — cancel it instead', 400);
    const escrow = listingEscrow(listing.id);
    const proof = await getAssetWithProof(m.rpcUrl, listing.assetId);
    if (proof.owner !== escrow.publicKey.toBase58()) {
      await devnetMarket.setListingStatus(listing.id, 'active', 'sold');
      throw fail('sold', 'This card was just sold', 409);
    }
    signers.push(escrow);
    offer = listingOffer(listing);
    assetId = listing.assetId;
    const split = splitSale(listing.priceLamports);
    tx.add(SystemProgram.transfer({ fromPubkey: buyer, toPubkey: new PublicKey(listing.seller), lamports: split.seller }));
    if (split.fee > 0) tx.add(SystemProgram.transfer({ fromPubkey: buyer, toPubkey: m.treasury, lamports: split.fee }));
    tx.add(buildBubblegumTransferIx(proof, buyer.toBase58()));
  }

  const { blockhash, lastValidBlockHeight } = await m.connection.getLatestBlockhash('confirmed');
  tx.recentBlockhash = blockhash;
  tx.lastValidBlockHeight = lastValidBlockHeight;
  tx.feePayer = buyer;
  tx.partialSign(...signers);
  return { tx, offer, assetId };
}

interface DasOwned {
  items?: { id: string; content?: { metadata?: { name?: string } }; compression?: { tree?: string } }[];
}

/** A print's asset id is predicted at build time; if another mint raced it, find the buyer's newest copy. */
async function resolvePrintAsset(rpcUrl: string, predicted: string, owner: string, name: string): Promise<string | null> {
  for (let i = 0; i < 8; i++) {
    if (await confirmCnftOwner(rpcUrl, predicted, owner)) return predicted;
    await new Promise((r) => setTimeout(r, 1500));
  }
  const res = await fetch(rpcUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      jsonrpc: '2.0',
      id: 'owned',
      method: 'getAssetsByOwner',
      params: { ownerAddress: owner, limit: 50, page: 1, sortBy: { sortBy: 'created', sortDirection: 'desc' } },
    }),
  }).catch(() => null);
  const json = (await res?.json().catch(() => null)) as { result?: DasOwned } | null;
  const hit = json?.result?.items?.find(
    (a) => a.compression?.tree === DEVNET_CARD_TREE.toBase58() && a.content?.metadata?.name === name,
  );
  return hit?.id ?? null;
}

/**
 * After the buy transaction lands: check the money went where it should and the
 * card is the buyer's, then log the sale (once per signature). Returns the card id.
 */
export async function settleOfferBuy(input: {
  kind: OfferKind;
  ref: string;
  buyer: string;
  signature: string;
  assetId: string;
}): Promise<{ assetId: string; name: string; lamports: number }> {
  const m = marketContext();
  let offer: Offer;
  let payTo: string;
  let minLamports: number;
  if (input.kind === 'print') {
    const card = await getCardById(input.ref);
    if (!card) throw fail('not_found', 'Card not found', 404);
    offer = printOffer(card);
    payTo = m.treasury.toBase58();
    minLamports = input.buyer === payTo ? Number.MIN_SAFE_INTEGER : offer.priceLamports;
  } else {
    const listing = await devnetMarket.getPlayerListing(input.ref);
    if (!listing) throw fail('not_found', 'Listing not found', 404);
    offer = listingOffer(listing);
    payTo = listing.seller;
    minLamports = splitSale(listing.priceLamports).seller;
  }

  const paid = await verifySolTransfer(m.connection, { signature: input.signature, from: input.buyer, to: payTo, minLamports });
  if (!paid.ok) throw fail('bad_payment', paid.reason ?? 'Payment not verified', 402);

  let assetId: string | null = input.assetId;
  if (input.kind === 'print') {
    assetId = await resolvePrintAsset(m.rpcUrl, input.assetId, input.buyer, offer.name);
  } else {
    let owned = false;
    for (let i = 0; i < 8 && !owned; i++) {
      owned = await confirmCnftOwner(m.rpcUrl, input.assetId, input.buyer);
      if (!owned) await new Promise((r) => setTimeout(r, 1500));
    }
    if (!owned) assetId = null;
  }
  if (!assetId) throw fail('indexing', 'Card delivered — the indexer is still catching up, retry in a moment', 409);

  await devnetMarket.recordSale({
    kind: input.kind,
    ref: input.ref,
    name: offer.name,
    image: offer.image,
    buyer: input.buyer,
    seller: offer.seller ?? null,
    assetId,
    signature: input.signature,
    lamports: offer.priceLamports,
  });
  return { assetId, name: offer.name, lamports: offer.priceLamports };
}

/* ------------------------------- listing --------------------------------- */

interface DasAssetLite {
  content?: { metadata?: { name?: string }; links?: { image?: string }; files?: { uri?: string }[] };
}

/** Step 1 of listing: a pending row + an unsigned transaction moving the card into the listing's escrow. */
export async function buildListTx(assetId: string, seller: string, priceLamports: number) {
  if (!Number.isSafeInteger(priceLamports) || priceLamports < MIN_LIST_LAMPORTS || priceLamports > MAX_LIST_LAMPORTS) {
    throw fail('bad_price', 'Price must be between 0.001 and 100 SOL', 400);
  }
  const m = marketContext();
  const proof = await getAssetWithProof(m.rpcUrl, assetId);
  if (proof.owner !== seller) throw fail('not_owner', 'You do not own this card', 403);
  if (proof.merkleTree !== DEVNET_CARD_TREE.toBase58()) {
    throw fail('unsupported', 'Only cards from this game’s devnet collection can be listed', 400);
  }
  const res = await fetch(m.rpcUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 'asset', method: 'getAsset', params: { id: assetId } }),
  });
  const asset = ((await res.json()) as { result?: DasAssetLite }).result;
  const name = asset?.content?.metadata?.name?.trim() || 'Pokémon card';
  const image = asset?.content?.links?.image ?? asset?.content?.files?.[0]?.uri ?? null;

  const listing = await devnetMarket.createListing({ assetId, seller, name, image, priceLamports });
  if (!listing) throw fail('already_listed', 'This card is already listed', 409);
  const { blockhash } = await m.connection.getLatestBlockhash('confirmed');
  const tx = buildCnftDepositTx(proof, listingEscrow(listing.id).publicKey.toBase58(), blockhash, { feePayer: seller });
  return { listing, tx };
}

/** Step 2: once the listing's escrow holds the card, the listing goes live. */
export async function activateListing(id: string, seller: string, attempts = 8): Promise<PlayerListing> {
  const m = marketContext();
  const listing = await devnetMarket.getPlayerListing(id);
  if (!listing || listing.seller !== seller) throw fail('not_found', 'Listing not found', 404);
  if (listing.status !== 'pending') return listing;
  let held = false;
  for (let i = 0; i < attempts && !held; i++) {
    held = await confirmCnftOwner(m.rpcUrl, listing.assetId, listingEscrow(id).publicKey.toBase58());
    if (!held && i + 1 < attempts) await new Promise((r) => setTimeout(r, 1500));
  }
  if (!held) throw fail('not_deposited', 'The card has not reached escrow yet — retry in a moment', 409);
  await devnetMarket.setListingStatus(id, 'pending', 'active');
  return { ...listing, status: 'active' };
}

/** Take a listing down; the listing's escrow sends the card back if it holds it (the vault pays the fee). */
export async function cancelListing(id: string, seller: string): Promise<{ returnSignature: string | null }> {
  const m = marketContext();
  const listing = await devnetMarket.getPlayerListing(id);
  if (!listing || listing.seller !== seller) throw fail('not_found', 'Listing not found', 404);
  if (listing.status !== 'pending' && listing.status !== 'active') throw fail('closed', `Listing is already ${listing.status}`, 409);

  const escrow = listingEscrow(id);
  const proof = await getAssetWithProof(m.rpcUrl, listing.assetId);
  if (proof.owner !== escrow.publicKey.toBase58()) {
    // Pending = the deposit never happened; active = it already sold on-chain.
    await devnetMarket.setListingStatus(id, listing.status, listing.status === 'pending' ? 'cancelled' : 'sold');
    if (listing.status === 'active') throw fail('sold', 'This card already sold', 409);
    return { returnSignature: null };
  }
  // Claim the row first so a double-click can't send the card twice.
  if (!(await devnetMarket.setListingStatus(id, listing.status, 'cancelled'))) throw fail('closed', 'Listing changed — refresh', 409);
  try {
    const { blockhash, lastValidBlockHeight } = await m.connection.getLatestBlockhash('confirmed');
    const tx = new Transaction({ feePayer: m.vault.publicKey, blockhash, lastValidBlockHeight }).add(
      buildBubblegumTransferIx(proof, seller),
    );
    tx.sign(m.vault, escrow);
    const sig = await m.connection.sendRawTransaction(tx.serialize());
    await m.connection.confirmTransaction({ signature: sig, blockhash, lastValidBlockHeight }, 'confirmed');
    return { returnSignature: sig };
  } catch (e) {
    await devnetMarket.setListingStatus(id, 'cancelled', listing.status);
    throw fail('return_failed', `Could not return the card: ${e instanceof Error ? e.message : 'unknown error'}`, 502);
  }
}

/** The seller's open listings; pending ones whose card reached escrow go live here. */
export async function myListings(seller: string): Promise<PlayerListing[]> {
  const rows = await devnetMarket.listSellerListings(seller);
  return Promise.all(rows.map((l) => (l.status === 'pending' ? activateListing(l.id, seller, 1).catch(() => l) : l)));
}

/** The player-facing market only runs while the app itself is on devnet (cards show up in the collection there). */
export async function assertDevnetMode(): Promise<void> {
  const { getEffectiveDasSettings } = await import('@battler/ingest');
  if ((await getEffectiveDasSettings()).mode !== 'devnet') throw fail('wrong_mode', 'The card market runs in devnet mode only', 403);
}

export function errorResponse(e: unknown) {
  const code = (e as { code?: string }).code;
  return { body: { error: e instanceof Error ? e.message : 'Market error', code }, status: errorStatus(e) };
}
