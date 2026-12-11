/**
 * Card-reserve loop (server only). Every few minutes, for each live coin:
 *   1. claim the pad's trading fees from the coin's DBC pool (the reserve wallet
 *      is the PoolConfig `feeClaimer`),
 *   2. credit half to the coin's reserve and send half to the platform treasury,
 *   3. when the reserve can afford the cheapest graded card of the coin's Pokémon
 *      on Magic Eden (Collector Crypt), swap SV151 → SOL on Jupiter and buy it.
 * Bought cards stay in the reserve wallet; nothing in the app withdraws them.
 *
 * Needs RESERVE_SECRET_KEY (that wallet), NEXT_PUBLIC_DBC_CONFIG and
 * MAGICEDEN_API_KEY. Without them the loop never starts / never buys.
 *
 * While the pad runs on DEVNET (the default) none of that is used: fees arrive
 * as test SOL in a reserve wallet derived from the vault key, and step 3 buys
 * from the devnet card market (a player's listing, else a house print) —
 * see runDevnetBuy. Nothing real is bought.
 */
import BN from 'bn.js';
import {
  Connection,
  Keypair,
  PublicKey,
  SystemProgram,
  Transaction,
  VersionedTransaction,
} from '@solana/web3.js';
import {
  createAssociatedTokenAccountIdempotentInstruction,
  createTransferCheckedInstruction,
  getAssociatedTokenAddressSync,
} from '@solana/spl-token';
import { keypairFromSecret } from '@battler/settlement';
import { getRedis, loadServerConfig } from '@battler/server-kit';
import {
  BUY_BUFFER_LAMPORTS,
  cheapestMatch,
  emptyReserve,
  LAMPORTS_PER_SOL,
  sizeSwapIn,
  splitFees,
  type CardListing,
  type ReserveState,
} from '@/lib/launch/cardReserve';
import { getLaunch, listLaunches, upsertLaunch, type LaunchRecord } from '@/lib/launch/padStore';
import { LAUNCH_CLUSTER, launchConnection } from '@/lib/launch/readMarkets';
import { getDbcClient, getLaunchpadTreasuryWallet, getQuoteMint, peekLaunchpadConfig } from '@/lib/meteora/dbc';
import { buildBuyTx } from './magicEden';
import { PAD_ON_DEVNET } from '@/lib/launch/cluster';
import { cheapestOffer, type Offer } from '@/lib/market/devnetOffers';
import { buildOfferBuy, searchOffers, settleOfferBuy } from './cardMarket';
import { loadDevnetReserveKeypair, loadVaultKeypair } from './vault';

const ME_LISTINGS = 'https://api-mainnet.magiceden.dev/v2/collections/collector_crypt/listings';
const JUP = 'https://lite-api.jup.ag/swap/v1';
const WSOL = 'So11111111111111111111111111111111111111112';
const SV151_DECIMALS = 6;
const LOOP_MS = 10 * 60_000;
const LISTINGS_TTL_MS = 10 * 60_000;
// ponytail: scans the 1000 cheapest Collector Crypt listings; a Pokémon whose
// cheapest card sits deeper than that shows "no listing" until prices move.
const MAX_PAGES = 10;

export function loadReserveKeypair(): Keypair | null {
  if (PAD_ON_DEVNET) return loadDevnetReserveKeypair();
  const s = process.env.RESERVE_SECRET_KEY?.trim();
  if (!s) return null;
  try {
    return keypairFromSecret(s);
  } catch {
    return null;
  }
}

/* --------------------------- card listings (read) -------------------------- */

type MeRow = {
  tokenMint?: string;
  price?: number;
  listingSource?: string;
  token?: { name?: string; image?: string; attributes?: { trait_type?: string; value?: unknown }[] };
};

function toListing(r: MeRow): CardListing | null {
  const traits = new Map((r.token?.attributes ?? []).map((a) => [a.trait_type, String(a.value ?? '')]));
  if (traits.get('Category') !== 'Pokemon' || traits.get('Type') !== 'Card') return null;
  const cardName = traits.get('Card Name');
  if (!r.tokenMint || typeof r.price !== 'number' || !cardName) return null;
  return {
    tokenMint: r.tokenMint,
    name: r.token?.name ?? cardName,
    cardName,
    image: r.token?.image ?? '',
    priceLamports: Math.round(r.price * 1e9),
    source: r.listingSource ?? '',
  };
}

let listingsCache: { at: number; rows: CardListing[] } | null = null;
let listingsLoading: Promise<CardListing[]> | null = null;

async function loadListings(): Promise<CardListing[]> {
  const rows: CardListing[] = [];
  for (let page = 0; page < MAX_PAGES; page++) {
    const res = await fetch(`${ME_LISTINGS}?offset=${page * 100}&limit=100&sort=listPrice&sort_direction=asc`, {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(12_000),
    });
    if (!res.ok) break;
    const batch = (await res.json()) as MeRow[];
    for (const r of batch) {
      const l = toListing(r);
      if (l) rows.push(l);
    }
    if (batch.length < 100) break;
    await new Promise((r) => setTimeout(r, 700)); // stay under ME's public rate limit
  }
  listingsCache = { at: Date.now(), rows };
  return rows;
}

/** Fresh-enough listings, loading them if needed. */
export async function cardListings(): Promise<CardListing[]> {
  if (listingsCache && Date.now() - listingsCache.at < LISTINGS_TTL_MS) return listingsCache.rows;
  listingsLoading ??= loadListings().finally(() => { listingsLoading = null; });
  return listingsLoading;
}

/* ----------------------- devnet market offers (read) ----------------------- */

const offerAsListing = (o: Offer): CardListing => ({
  tokenMint: o.ref,
  name: o.name,
  cardName: o.name,
  image: o.image ?? '',
  priceLamports: o.priceLamports,
  source: o.kind,
});

const offerCache = new Map<string, { at: number; offer: Offer | null }>();
async function nextDevnetOffer(target: string): Promise<Offer | null> {
  const key = target.toLowerCase();
  const hit = offerCache.get(key);
  if (hit && Date.now() - hit.at < LISTINGS_TTL_MS) return hit.offer;
  const offer = cheapestOffer(await searchOffers(target), target);
  offerCache.set(key, { at: Date.now(), offer });
  return offer;
}

/** The card a reserve for `target` would buy next (either cluster). */
export async function nextCardFor(target: string): Promise<CardListing | null> {
  if (PAD_ON_DEVNET) {
    const o = await nextDevnetOffer(target);
    return o && offerAsListing(o);
  }
  return cheapestMatch(await cardListings(), target);
}

/** Cached-only lookup for page views: never blocks a request on Magic Eden. */
export function peekNextCard(target: string): CardListing | null | undefined {
  if (PAD_ON_DEVNET) {
    const hit = offerCache.get(target.toLowerCase());
    if (!hit || Date.now() - hit.at >= LISTINGS_TTL_MS) void nextDevnetOffer(target).catch(() => {});
    return hit ? hit.offer && offerAsListing(hit.offer) : undefined;
  }
  if (!listingsCache || Date.now() - listingsCache.at >= LISTINGS_TTL_MS) {
    void cardListings().catch(() => {});
    if (!listingsCache) return undefined; // still loading
  }
  return cheapestMatch(listingsCache.rows, target);
}

/* ------------------------------ chain helpers ------------------------------ */

async function confirmSig(conn: Connection, sig: string): Promise<void> {
  for (let i = 0; i < 45; i++) {
    const { value } = await conn.getSignatureStatus(sig, { searchTransactionHistory: false });
    if (value?.err) throw new Error(`tx ${sig} failed: ${JSON.stringify(value.err)}`);
    if (value?.confirmationStatus === 'confirmed' || value?.confirmationStatus === 'finalized') return;
    await new Promise((r) => setTimeout(r, 2_000));
  }
  throw new Error(`tx ${sig} not confirmed in time`);
}

async function sendLegacy(conn: Connection, tx: Transaction, kp: Keypair): Promise<string> {
  const { blockhash } = await conn.getLatestBlockhash('confirmed');
  tx.recentBlockhash = blockhash;
  tx.feePayer = kp.publicKey;
  tx.sign(kp);
  const sig = await conn.sendRawTransaction(tx.serialize(), { maxRetries: 3 });
  await confirmSig(conn, sig);
  return sig;
}

async function sendBase64(conn: Connection, b64: string, versioned: boolean, kp: Keypair): Promise<string> {
  const bytes = Buffer.from(b64, 'base64');
  let raw: Uint8Array;
  if (versioned) {
    const tx = VersionedTransaction.deserialize(bytes);
    tx.sign([kp]);
    raw = tx.serialize();
  } else {
    const tx = Transaction.from(bytes);
    tx.partialSign(kp);
    raw = tx.serialize();
  }
  const sig = await conn.sendRawTransaction(raw, { maxRetries: 3 });
  await confirmSig(conn, sig);
  return sig;
}

async function claimFees(conn: Connection, kp: Keypair, pool: PublicKey): Promise<bigint> {
  const client = getDbcClient(conn);
  const { current } = await client.state.getPoolFeeMetrics(pool);
  const owed = BigInt(current.partnerQuoteFee.toString());
  if (owed === 0n) return 0n;
  const tx = await client.partner.claimPartnerTradingFee({
    feeClaimer: kp.publicKey,
    payer: kp.publicKey,
    pool,
    maxBaseAmount: new BN(0),
    maxQuoteAmount: new BN(owed.toString()), // claim exactly what we credit
  });
  await sendLegacy(conn, tx, kp);
  return owed;
}

async function sendToTreasury(conn: Connection, kp: Keypair, amount: bigint): Promise<string> {
  if (PAD_ON_DEVNET) {
    const tx = new Transaction().add(
      SystemProgram.transfer({ fromPubkey: kp.publicKey, toPubkey: getLaunchpadTreasuryWallet(), lamports: amount }),
    );
    return sendLegacy(conn, tx, kp);
  }
  const mint = getQuoteMint(LAUNCH_CLUSTER);
  const programId = (await conn.getAccountInfo(mint))?.owner;
  if (!programId) throw new Error('SV151 mint not found');
  const treasury = getLaunchpadTreasuryWallet();
  const from = getAssociatedTokenAddressSync(mint, kp.publicKey, false, programId);
  const to = getAssociatedTokenAddressSync(mint, treasury, true, programId);
  const tx = new Transaction().add(
    createAssociatedTokenAccountIdempotentInstruction(kp.publicKey, to, treasury, mint, programId),
    createTransferCheckedInstruction(from, mint, to, kp.publicKey, amount, SV151_DECIMALS, [], programId),
  );
  return sendLegacy(conn, tx, kp);
}

type JupQuote = { inAmount: string; otherAmountThreshold: string } & Record<string, unknown>;

async function quoteSv151In(amountRaw: bigint): Promise<JupQuote> {
  const qs = new URLSearchParams({
    inputMint: getQuoteMint(LAUNCH_CLUSTER).toBase58(),
    outputMint: WSOL,
    amount: amountRaw.toString(),
    slippageBps: '200',
  });
  const r = await fetch(`${JUP}/quote?${qs}`, { signal: AbortSignal.timeout(12_000) });
  const body = (await r.json()) as JupQuote & { error?: string };
  if (!r.ok || body.error) throw new Error(`Jupiter quote failed: ${body.error ?? r.status}`);
  return body;
}

/** Smallest swap whose guaranteed SOL out covers `need`; null while the reserve can't afford it. */
async function quoteForSol(need: number, reserveRaw: bigint): Promise<JupQuote | null> {
  if (reserveRaw <= 0n) return null;
  const full = await quoteSv151In(reserveRaw);
  const amount = sizeSwapIn(reserveRaw, BigInt(full.otherAmountThreshold), BigInt(need));
  if (amount === null) return null;
  if (amount === reserveRaw) return full;
  const q = await quoteSv151In(amount);
  return BigInt(q.otherAmountThreshold) >= BigInt(need) ? q : full;
}

async function swapToSol(conn: Connection, kp: Keypair, quote: Record<string, unknown>): Promise<string> {
  const r = await fetch(`${JUP}/swap`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      quoteResponse: quote,
      userPublicKey: kp.publicKey.toBase58(),
      wrapAndUnwrapSol: true,
      dynamicComputeUnitLimit: true,
      prioritizationFeeLamports: 'auto',
    }),
    signal: AbortSignal.timeout(15_000),
  });
  const body = (await r.json()) as { swapTransaction?: string; error?: string };
  if (!r.ok || !body.swapTransaction) throw new Error(`Jupiter swap failed: ${body.error ?? r.status}`);
  return sendBase64(conn, body.swapTransaction, true, kp);
}

/* --------------------------------- the loop -------------------------------- */

async function save(launch: LaunchRecord, reserve: ReserveState): Promise<void> {
  // re-read so a concurrent metadata/status update isn't overwritten
  const fresh = (await getLaunch(launch.mint)) ?? launch;
  await upsertLaunch({ ...fresh, reserve });
}

async function runForLaunch(conn: Connection, kp: Keypair, launch: LaunchRecord, hasMeKey: boolean): Promise<void> {
  const reserve: ReserveState = { ...emptyReserve(), ...launch.reserve };
  const target = launch.reserveTarget!;

  // 1–2. fees → reserve half + platform half
  const claimed = await claimFees(conn, kp, new PublicKey(launch.pool));
  if (claimed > 0n) {
    const { reserve: toReserve, platform } = splitFees(claimed);
    reserve.reserveRaw = (BigInt(reserve.reserveRaw) + toReserve).toString();
    await save(launch, reserve);
    if (platform > 0n) {
      await sendToTreasury(conn, kp, platform);
      reserve.platformRaw = (BigInt(reserve.platformRaw) + platform).toString();
      await save(launch, reserve);
    }
  }

  // 3. buy the cheapest card of the target once affordable
  if (PAD_ON_DEVNET) return runDevnetBuy(conn, kp, launch, reserve);
  const card = cheapestMatch(await cardListings(), target);
  if (!card) {
    reserve.lastNote = `No ${target} card listed among the cheapest Collector Crypt cards right now.`;
    return save(launch, reserve);
  }
  if (!hasMeKey) {
    reserve.lastNote = 'Saving up — card buying switches on once the Magic Eden key is set.';
    return save(launch, reserve);
  }
  const need = card.priceLamports + BUY_BUFFER_LAMPORTS - reserve.solLamports;
  if (need > 0) {
    const quote = await quoteForSol(need, BigInt(reserve.reserveRaw));
    if (!quote) {
      reserve.lastNote = `Saving up for ${card.name}.`;
      return save(launch, reserve);
    }
    // Book the swap before sending: a crash mid-swap can then only under-spend
    // the reserve, never double-spend it.
    const before = { ...reserve };
    reserve.reserveRaw = (BigInt(reserve.reserveRaw) - BigInt(quote.inAmount)).toString();
    reserve.solLamports += Number(quote.otherAmountThreshold); // guaranteed minimum out
    await save(launch, reserve);
    try {
      await swapToSol(conn, kp, quote);
    } catch (e) {
      await save(launch, before);
      throw e;
    }
  }
  const buy = await buildBuyTx(card.tokenMint, kp.publicKey.toBase58());
  const sig = await sendBase64(conn, buy.txBase64, buy.versioned, kp);
  reserve.solLamports = Math.max(0, reserve.solLamports - card.priceLamports - BUY_BUFFER_LAMPORTS);
  reserve.cards = [
    ...reserve.cards,
    { mint: card.tokenMint, name: card.name, image: card.image, priceLamports: card.priceLamports, signature: sig, at: new Date().toISOString() },
  ];
  reserve.lastNote = `Bought ${card.name}.`;
  await save(launch, reserve);
}

/** Devnet tx fee headroom booked with each buy (the reserve wallet pays the fee). */
const DEVNET_TX_FEE = 10_000;

/** Devnet step 3: the reserve already holds test SOL — buy straight from the devnet market. */
async function runDevnetBuy(conn: Connection, kp: Keypair, launch: LaunchRecord, reserve: ReserveState): Promise<void> {
  const target = launch.reserveTarget!;
  offerCache.delete(target.toLowerCase());
  const offer = await nextDevnetOffer(target);
  if (!offer) {
    reserve.lastNote = `No ${target} card on the devnet market right now.`;
    return save(launch, reserve);
  }
  const cost = BigInt(offer.priceLamports + DEVNET_TX_FEE);
  const saved = BigInt(reserve.reserveRaw);
  if (saved < cost) {
    reserve.lastNote = `Saving up for ${offer.name} — ${(Number(saved) / LAMPORTS_PER_SOL).toFixed(4)} of ${(Number(cost) / LAMPORTS_PER_SOL).toFixed(4)} SOL.`;
    return save(launch, reserve);
  }
  // Book the spend first: a crash mid-buy can only under-spend, never double-spend.
  const before = { ...reserve };
  reserve.reserveRaw = (saved - cost).toString();
  await save(launch, reserve);
  let sig: string | null = null;
  let assetId: string;
  try {
    const built = await buildOfferBuy(offer.kind, offer.ref, kp.publicKey);
    assetId = built.assetId;
    built.tx.partialSign(kp);
    sig = await conn.sendRawTransaction(built.tx.serialize(), { maxRetries: 3 });
    await confirmSig(conn, sig);
  } catch (e) {
    // Give the money back only if the buy surely didn't happen; a confirm timeout may still land.
    if (!sig || /failed/.test(e instanceof Error ? e.message : '')) await save(launch, before);
    throw e;
  }
  // The card is ours on-chain now; logging the sale is best-effort (indexer lag).
  const settled = await settleOfferBuy({ kind: offer.kind, ref: offer.ref, buyer: kp.publicKey.toBase58(), signature: sig, assetId }).catch(() => null);
  reserve.cards = [
    ...reserve.cards,
    { mint: settled?.assetId ?? assetId, name: offer.name, image: offer.image ?? '', priceLamports: offer.priceLamports, signature: sig, at: new Date().toISOString() },
  ];
  reserve.lastNote = `Bought ${offer.name} (${offer.kind === 'player' ? 'from a player' : 'house print'}).`;
  offerCache.delete(target.toLowerCase());
  await save(launch, reserve);
}

/** Devnet only: keep the reserve wallet in fee money by topping it up from the vault. */
async function ensureDevnetGas(conn: Connection, kp: Keypair): Promise<void> {
  const vault = loadVaultKeypair();
  if (!vault || (await conn.getBalance(kp.publicKey, 'confirmed')) >= 10_000_000) return;
  const tx = new Transaction().add(SystemProgram.transfer({ fromPubkey: vault.publicKey, toPubkey: kp.publicKey, lamports: 50_000_000 }));
  await sendLegacy(conn, tx, vault);
}

let running = false;

export async function runReserveCycle(): Promise<void> {
  const kp = loadReserveKeypair();
  if (!kp || !peekLaunchpadConfig() || running) return;
  // one cycle at a time across every web replica: whoever takes the lock runs it, the rest skip
  if ((await getRedis().set('sv151:reserve:cycle-lock', String(process.pid), 'EX', LOOP_MS / 1000 - 30, 'NX').catch(() => 'OK')) !== 'OK') return;
  running = true;
  try {
    const conn = launchConnection();
    const launches = (await listLaunches()).filter((l) => l.status === 'live' && l.reserveTarget && l.pool);
    if (launches.length === 0) return;
    if (PAD_ON_DEVNET) await ensureDevnetGas(conn, kp);
    const hasMeKey = Boolean(loadServerConfig().magicEdenApiKey);
    for (const launch of launches) {
      try {
        await runForLaunch(conn, kp, launch, hasMeKey);
      } catch (e) {
        const reserve = { ...emptyReserve(), ...(await getLaunch(launch.mint))?.reserve };
        reserve.lastNote = `Last run failed: ${e instanceof Error ? e.message.slice(0, 160) : 'error'}`;
        await save(launch, { ...reserve, lastRunAt: new Date().toISOString() });
        console.error('[card-reserve]', launch.mint, e);
        continue;
      }
      const after = (await getLaunch(launch.mint))?.reserve;
      if (after) await save(launch, { ...after, lastRunAt: new Date().toISOString() });
    }
  } finally {
    running = false;
  }
}

export function startReserveLoop(): void {
  const g = globalThis as { __cardReserveLoop?: boolean };
  if (g.__cardReserveLoop) return;
  g.__cardReserveLoop = true;
  setTimeout(() => void runReserveCycle(), 60_000);
  setInterval(() => void runReserveCycle(), LOOP_MS);
}
