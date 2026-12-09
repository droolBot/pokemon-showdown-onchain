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
 */
import BN from 'bn.js';
import {
  Connection,
  Keypair,
  PublicKey,
  Transaction,
  VersionedTransaction,
} from '@solana/web3.js';
import {
  createAssociatedTokenAccountIdempotentInstruction,
  createTransferCheckedInstruction,
  getAssociatedTokenAddressSync,
} from '@solana/spl-token';
import { keypairFromSecret } from '@battler/settlement';
import { loadServerConfig } from '@battler/server-kit';
import {
  BUY_BUFFER_LAMPORTS,
  cheapestMatch,
  emptyReserve,
  sizeSwapIn,
  splitFees,
  type CardListing,
  type ReserveState,
} from '@/lib/launch/cardReserve';
import { getLaunch, listLaunches, upsertLaunch, type LaunchRecord } from '@/lib/launch/padStore';
import { LAUNCH_CLUSTER, mainnetConnection } from '@/lib/launch/readMarkets';
import { getDbcClient, getLaunchpadTreasuryWallet, getQuoteMint, peekLaunchpadConfig } from '@/lib/meteora/dbc';
import { buildBuyTx } from './magicEden';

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

/** Cached-only lookup for page views: never blocks a request on Magic Eden. */
export function peekNextCard(target: string): CardListing | null | undefined {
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

let running = false;

export async function runReserveCycle(): Promise<void> {
  const kp = loadReserveKeypair();
  if (!kp || !peekLaunchpadConfig() || running) return;
  running = true; // ponytail: one web instance; use a Redis lock if this ever scales out
  try {
    const conn = mainnetConnection();
    const hasMeKey = Boolean(loadServerConfig().magicEdenApiKey);
    for (const launch of await listLaunches()) {
      if (launch.status !== 'live' || !launch.reserveTarget || !launch.pool) continue;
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
