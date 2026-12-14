/**
 * Read the pad's DBC pools (test-SOL quote on devnet, SV151 on mainnet) for the
 * board, coin page, and stats.
 * getProgramAccounts needs Helius; the registry covers pools this app launched
 * even when the public RPC refuses a full scan.
 */
import { Connection, PublicKey, type TokenBalance } from '@solana/web3.js';
import { loadServerConfig } from '@battler/server-kit';
import { LAUNCHPAD_CURVE_INPUT } from '@/lib/meteora/curve';
import {
  DBC_POOL_AUTHORITY,
  DBC_PROGRAM_ID,
  SV151_MINT,
  getDbcClient,
  getQuoteMint,
  getLaunchpadTreasuryWallet,
  peekLaunchpadConfig,
} from '@/lib/meteora/dbc';
import { quoteUiPerToken } from '@/lib/meteora/price';
import { LAUNCH_CLUSTER, QUOTE_DECIMALS, type LaunchCluster } from '@/lib/launch/cluster';
import {
  getCandles,
  HIDDEN_MINTS,
  listLaunches,
  pushCandle,
  type Candle,
  type LaunchRecord,
} from '@/lib/launch/padStore';

export { LAUNCH_CLUSTER };
const SUPPLY = LAUNCHPAD_CURVE_INPUT.totalTokenSupply;
const QUOTE_UNIT = 10 ** QUOTE_DECIMALS;

/** RPC for the cluster the pad runs on (Helius when configured). */
export function launchRpc(): string {
  const devnet = LAUNCH_CLUSTER === 'devnet';
  try {
    const cfg = loadServerConfig();
    const url = devnet ? cfg.heliusDevnetRpcUrl : cfg.heliusRpcUrl;
    if (url) return url;
  } catch {
    /* env-only fallback */
  }
  return devnet
    ? process.env.HELIUS_DEVNET_RPC_URL || 'https://api.devnet.solana.com'
    : process.env.HELIUS_RPC_URL || process.env.NEXT_PUBLIC_RPC || 'https://api.mainnet-beta.solana.com';
}

export function launchConnection(): Connection {
  return new Connection(launchRpc(), 'confirmed');
}

/**
 * Wait for a signature to confirm by polling (~90s). Server-relayed wallet txs
 * carry no lastValidBlockHeight after deserializing, which makes
 * confirmTransaction's block-height strategy give up immediately.
 */
export async function confirmSignature(conn: Connection, sig: string): Promise<void> {
  for (let i = 0; i < 45; i++) {
    const { value } = await conn.getSignatureStatus(sig, { searchTransactionHistory: false });
    if (value?.err) throw new Error(`transaction failed: ${JSON.stringify(value.err)}`);
    if (value?.confirmationStatus === 'confirmed' || value?.confirmationStatus === 'finalized') return;
    await new Promise((r) => setTimeout(r, 2_000));
  }
  throw new Error(`transaction ${sig} was not confirmed in time`);
}

export type MarketView = {
  mint: string;
  pool: string;
  name: string;
  symbol: string;
  description: string;
  image: string;
  website?: string;
  twitter?: string;
  telegram?: string;
  creator: string;
  createdAt: string;
  signature?: string;
  priceQuote: number | null;
  priceUsd: number | null;
  marketCapQuote: number | null;
  marketCapUsd: number | null;
  curveProgress: number | null;
  migrated: boolean;
  quoteReserveUi: number | null;
  /** null on the board, which doesn't load trades (one RPC scan per coin) — only the coin page has it. */
  volume24hQuote: number | null;
  volume24hUsd: number | null;
  feesQuote: number | null;
  holdersTop: { address: string; uiAmount: number }[];
  spark: number[];
  trades: TradeView[];
};

export type TradeView = {
  sig: string;
  ts: number;
  side: 'buy' | 'sell';
  quoteUi: number;
  baseUi: number;
  price: number;
};

export type BoardPayload = {
  configSet: boolean;
  config: string | null;
  cluster: LaunchCluster;
  quoteMint: string;
  treasury: string;
  sv151Usd: number | null;
  initialMarketCap: number;
  migrationMarketCap: number;
  supply: number;
  markets: MarketView[];
  totals: {
    count: number;
    volume24hUsd: number | null;
    tvlUsd: number | null;
    volume24hQuote: number | null;
    tvlQuote: number;
    feesQuote: number;
  };
  indexNote: string | null;
};

type PoolSnap = {
  pool: string;
  mint: string;
  creator: string;
  sqrtPrice: bigint;
  quoteReserveRaw: bigint;
  migrated: boolean;
  feesQuoteRaw: bigint;
};

let usdCache: { at: number; usd: number | null } = { at: 0, usd: null };
let tradeCache = new Map<string, { at: number; trades: TradeView[] }>();

export async function sv151UsdPrice(): Promise<number | null> {
  if (LAUNCH_CLUSTER === 'devnet') return null; // test SOL has no dollar price
  if (Date.now() - usdCache.at < 60_000) return usdCache.usd;
  try {
    const res = await fetch(
      `https://lite-api.jup.ag/price/v3?ids=${SV151_MINT.toBase58()}`,
      { cache: 'no-store', signal: AbortSignal.timeout(8000) },
    );
    if (!res.ok) throw new Error(String(res.status));
    const body = (await res.json()) as Record<string, { usdPrice?: number }>;
    const usd = body[SV151_MINT.toBase58()]?.usdPrice ?? null;
    usdCache = { at: Date.now(), usd: typeof usd === 'number' ? usd : null };
  } catch {
    usdCache = { at: Date.now(), usd: usdCache.usd };
  }
  return usdCache.usd;
}

function bn(value: { toString(): string } | undefined): bigint {
  if (!value) return 0n;
  try {
    return BigInt(value.toString());
  } catch {
    return 0n;
  }
}

type PoolFields = {
  creator?: PublicKey;
  baseMint?: PublicKey;
  sqrtPrice?: { toString(): string };
  quoteReserve?: { toString(): string };
  isMigrated?: number;
  partnerQuoteFee?: { toString(): string };
  protocolQuoteFee?: { toString(): string };
  metrics?: { totalTradingQuoteFee?: { toString(): string } };
};

/** DBC SDK ≥1.5 nests a pool's fields under `poolState`; older builds didn't. */
function snapFromAccount(pool: string, raw: PoolFields & { poolState?: PoolFields }): PoolSnap | null {
  const account = raw.poolState ?? raw;
  if (!account.baseMint) return null;
  const fees = bn(account.partnerQuoteFee) + bn(account.protocolQuoteFee);
  return {
    pool,
    mint: account.baseMint.toBase58(),
    creator: account.creator?.toBase58() ?? '',
    sqrtPrice: bn(account.sqrtPrice),
    quoteReserveRaw: bn(account.quoteReserve),
    migrated: account.isMigrated === 1,
    feesQuoteRaw: fees,
  };
}

async function poolsFromChain(connection: Connection, config: PublicKey | null): Promise<{
  snaps: PoolSnap[];
  note: string | null;
}> {
  if (!config) return { snaps: [], note: null };
  try {
    const client = getDbcClient(connection);
    const rows = await Promise.race([
      client.state.getPoolsByConfig(config),
      new Promise<never>((_, reject) => setTimeout(() => reject(new Error('pool index timed out')), 12_000)),
    ]);
    const snaps: PoolSnap[] = [];
    for (const row of rows) {
      const key = (row as { publicKey?: PublicKey }).publicKey;
      const account = (row as { account?: Parameters<typeof snapFromAccount>[1] }).account;
      if (!key || !account) continue;
      const snap = snapFromAccount(key.toBase58(), account);
      if (snap) snaps.push(snap);
    }
    return { snaps, note: null };
  } catch (e) {
    const message = e instanceof Error ? e.message : 'pool index failed';
    return {
      snaps: [],
      note: `On-chain pool scan did not complete (${message}). Showing launches saved by this app. Set HELIUS_API_KEY so getProgramAccounts can list every pool on the shared config.`,
    };
  }
}

async function snapByPool(connection: Connection, pool: string): Promise<PoolSnap | null> {
  try {
    const client = getDbcClient(connection);
    const account = await client.state.getPool(pool);
    if (!account) return null;
    return snapFromAccount(pool, account as Parameters<typeof snapFromAccount>[1]);
  } catch {
    return null;
  }
}

async function progressOf(connection: Connection, pool: string, snap: PoolSnap | null): Promise<number | null> {
  if (snap?.migrated) return 1;
  try {
    const client = getDbcClient(connection);
    const p = await client.state.getPoolQuoteTokenCurveProgress(pool);
    if (typeof p === 'number' && Number.isFinite(p)) return Math.max(0, Math.min(1, p));
  } catch {
    /* fall through */
  }
  return null;
}

async function tradesFor(connection: Connection, pool: string, mint: string): Promise<TradeView[]> {
  const hit = tradeCache.get(pool);
  if (hit && Date.now() - hit.at < 30_000) return hit.trades;
  const trades: TradeView[] = [];
  const quoteMint = getQuoteMint(LAUNCH_CLUSTER).toBase58();
  try {
    const sigs = await connection.getSignaturesForAddress(new PublicKey(pool), { limit: 24 });
    const parsed = await connection.getParsedTransactions(
      sigs.map((s) => s.signature),
      { maxSupportedTransactionVersion: 0 },
    );
    parsed.forEach((tx, i) => {
      if (!tx?.meta) return;
      // The trader's side, read off the pool's own vaults (owned by the DBC pool
      // authority): works for SV151 and for native SOL, whose wrapped account
      // the trader opens and closes inside the same transaction.
      const vaultOwner = DBC_POOL_AUTHORITY.toBase58();
      const delta = (token: string) => {
        const amt = (list: TokenBalance[] | null | undefined) =>
          list?.find((b) => b.mint === token && b.owner === vaultOwner)?.uiTokenAmount.uiAmount ?? 0;
        return amt(tx.meta?.preTokenBalances) - amt(tx.meta?.postTokenBalances);
      };
      const quoteUi = delta(quoteMint);
      const baseUi = delta(mint);
      if (!quoteUi || !baseUi) return;
      const price = Math.abs(quoteUi / baseUi);
      trades.push({
        sig: sigs[i]!.signature,
        ts: (tx.blockTime ?? sigs[i]!.blockTime ?? 0) * 1000,
        side: quoteUi < 0 ? 'buy' : 'sell',
        quoteUi: Math.abs(quoteUi),
        baseUi: Math.abs(baseUi),
        price,
      });
    });
  } catch {
    /* public RPC may throttle history */
  }
  trades.sort((a, b) => b.ts - a.ts);
  tradeCache.set(pool, { at: Date.now(), trades });
  return trades;
}

async function topHolders(connection: Connection, mint: string): Promise<{ address: string; uiAmount: number }[]> {
  try {
    const largest = await connection.getTokenLargestAccounts(new PublicKey(mint));
    return largest.value.slice(0, 10).map((a) => ({
      address: a.address.toBase58(),
      uiAmount: a.uiAmount ?? 0,
    }));
  } catch {
    return [];
  }
}

function volume24h(trades: TradeView[]): number {
  const cutoff = Date.now() - 24 * 60 * 60 * 1000;
  return trades.filter((t) => t.ts >= cutoff).reduce((sum, t) => sum + t.quoteUi, 0);
}

async function toView(
  connection: Connection,
  row: LaunchRecord | null,
  snap: PoolSnap | null,
  usd: number | null,
  withDetail: boolean,
): Promise<MarketView | null> {
  const mint = snap?.mint ?? row?.mint;
  const pool = snap?.pool ?? row?.pool;
  if (!mint || !pool) return null;
  const priceQuote = snap && snap.sqrtPrice > 0n ? quoteUiPerToken(snap.sqrtPrice, LAUNCHPAD_CURVE_INPUT.tokenBaseDecimal, QUOTE_DECIMALS) : null;
  const migrated = Boolean(snap?.migrated);
  const trades = withDetail ? await tradesFor(connection, pool, mint) : [];
  const vol = withDetail ? volume24h(trades) : null;
  let candles: Candle[] = [...(await getCandles(mint))];
  if (priceQuote != null) {
    candles = await pushCandle(mint, { t: Math.floor(Date.now() / 1000), price: priceQuote, volume: 0 });
    candles = [...candles];
  }
  for (const t of trades) {
    if (t.price > 0) candles.push({ t: Math.floor(t.ts / 1000), price: t.price, volume: t.quoteUi });
  }
  candles.sort((a, b) => a.t - b.t);
  const spark = candles.slice(-48).map((c) => c.price);
  const quoteReserveUi = snap ? Number(snap.quoteReserveRaw) / QUOTE_UNIT : null;
  const feesQuote = snap ? Number(snap.feesQuoteRaw) / QUOTE_UNIT : null;
  return {
    mint,
    pool,
    name: row?.name || 'Untitled',
    symbol: row?.symbol || mint.slice(0, 4).toUpperCase(),
    description: row?.description || '',
    image: row?.image || '',
    website: row?.website,
    twitter: row?.twitter,
    telegram: row?.telegram,
    creator: row?.creator || snap?.creator || '',
    createdAt: row?.createdAt || new Date(0).toISOString(),
    signature: row?.signature,
    priceQuote,
    priceUsd: priceQuote != null && usd != null ? priceQuote * usd : null,
    marketCapQuote: priceQuote != null ? priceQuote * SUPPLY : null,
    marketCapUsd: priceQuote != null && usd != null ? priceQuote * SUPPLY * usd : null,
    curveProgress: await progressOf(connection, pool, snap),
    migrated,
    quoteReserveUi,
    volume24hQuote: vol,
    volume24hUsd: usd != null && vol != null ? vol * usd : null,
    feesQuote,
    holdersTop: withDetail ? await topHolders(connection, mint) : [],
    spark,
    trades,
  };
}

/**
 * The whole pad, scanned from the chain. Shared for 10 s (and while a scan is running) so the
 * board, every portfolio and the quote page don't each rescan every pool per request.
 */
let boardShared: { at: number; board: Promise<BoardPayload> } | undefined;
export function readBoard(): Promise<BoardPayload> {
  if (boardShared && Date.now() - boardShared.at < 10_000) return boardShared.board;
  const board = scanBoard().catch((e: unknown) => {
    boardShared = undefined; // never keep a failed scan
    throw e;
  });
  boardShared = { at: Date.now(), board };
  return board;
}

async function scanBoard(): Promise<BoardPayload> {
  const config = peekLaunchpadConfig();
  const usd = await sv151UsdPrice();
  const connection = launchConnection();
  const saved = (await listLaunches()).filter((l) => l.status === 'live' || l.pool);
  const chain = await poolsFromChain(connection, config);
  const byMint = new Map<string, { row: LaunchRecord | null; snap: PoolSnap | null }>();
  for (const row of saved) byMint.set(row.mint, { row, snap: null });
  for (const snap of chain.snaps) {
    if (HIDDEN_MINTS.has(snap.mint)) continue;
    const prev = byMint.get(snap.mint);
    byMint.set(snap.mint, { row: prev?.row ?? null, snap });
  }
  const markets: MarketView[] = [];
  for (const { row, snap } of byMint.values()) {
    let resolved = snap;
    if (!resolved && row?.pool) resolved = await snapByPool(connection, row.pool);
    const view = await toView(connection, row, resolved, usd, false);
    if (view) markets.push(view);
  }
  markets.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  const feesQuote = markets.reduce((s, m) => s + (m.feesQuote ?? 0), 0);
  const tvlQuote = markets.reduce((s, m) => s + (m.quoteReserveUi ?? 0), 0);
  const known = markets.every((m) => m.volume24hQuote != null);
  const volQuote = known ? markets.reduce((s, m) => s + (m.volume24hQuote ?? 0), 0) : null;
  return {
    configSet: Boolean(config),
    config: config?.toBase58() ?? null,
    cluster: LAUNCH_CLUSTER,
    quoteMint: getQuoteMint(LAUNCH_CLUSTER).toBase58(),
    treasury: getLaunchpadTreasuryWallet().toBase58(),
    sv151Usd: usd,
    initialMarketCap: LAUNCHPAD_CURVE_INPUT.initialMarketCap,
    migrationMarketCap: LAUNCHPAD_CURVE_INPUT.migrationMarketCap,
    supply: SUPPLY,
    markets,
    totals: {
      count: markets.length,
      volume24hUsd: usd != null && volQuote != null ? volQuote * usd : null,
      tvlUsd: usd != null ? tvlQuote * usd : null,
      volume24hQuote: volQuote,
      tvlQuote,
      feesQuote,
    },
    indexNote: chain.note,
  };
}

export async function readCoin(mint: string): Promise<MarketView | null> {
  if (HIDDEN_MINTS.has(mint)) return null;
  try {
    new PublicKey(mint);
  } catch {
    return null;
  }
  const connection = launchConnection();
  const usd = await sv151UsdPrice();
  const saved = (await listLaunches()).find((l) => l.mint === mint) ?? null;
  let snap = saved?.pool ? await snapByPool(connection, saved.pool) : null;
  if (!snap) {
    const config = peekLaunchpadConfig();
    if (config) {
      try {
        const found = await getDbcClient(connection).state.getPoolByBaseMint(mint);
        const key = (found as { publicKey?: PublicKey } | null)?.publicKey;
        const account = (found as { account?: Parameters<typeof snapFromAccount>[1] } | null)?.account;
        if (key && account) snap = snapFromAccount(key.toBase58(), account);
      } catch {
        snap = null;
      }
    }
  }
  if (!snap && !saved) return null;
  return toView(connection, saved, snap, usd, true);
}

export function curveConstants() {
  return {
    cluster: LAUNCH_CLUSTER,
    quoteMint: getQuoteMint(LAUNCH_CLUSTER).toBase58(),
    treasury: getLaunchpadTreasuryWallet().toBase58(),
    config: peekLaunchpadConfig()?.toBase58() ?? null,
    configSet: Boolean(peekLaunchpadConfig()),
    initialMarketCap: LAUNCHPAD_CURVE_INPUT.initialMarketCap,
    migrationMarketCap: LAUNCHPAD_CURVE_INPUT.migrationMarketCap,
    supply: SUPPLY,
    feeStartBps: LAUNCHPAD_CURVE_INPUT.baseFeeBps ?? 400,
    feeEndBps: LAUNCHPAD_CURVE_INPUT.endingFeeBps ?? 250,
    dbcProgram: DBC_PROGRAM_ID.toBase58(),
  };
}
