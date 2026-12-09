/**
 * Meteora DBC client wrapper for the SV151 launchpad.
 *
 * The quote mint is **locked to SV151** (`SV151D5pjygAKA8aJJcKzm4wFnRX5G92Fye94jQJk7g`).
 * The launchpad uses **one partner PoolConfig** (`NEXT_PUBLIC_DBC_CONFIG`). Each
 * user launch is `client.creator.createPool` — not `createConfigAndPool`.
 * The base mint Keypair is generated on the server and `partialSign`-ed there;
 * the wallet never sees its secret key.
 *
 * `createConfigAndPool` is kept as `buildCreateLaunchpadConfigTransaction` for
 * the one-time admin/script that creates the shared config.
 *
 * Product `createPool` is built on the server. The base-mint Keypair is
 * generated there, `partialSign`ed, and discarded — the browser only receives
 * a serialized transaction and never a mint secret. The one-time partner
 * `createConfig` is signed by `LAUNCHPAD_AUTHORITY` on POST `/api/launch/config`
 * (or the operator script) — the authority secret never ships to the browser.
 */
import BN from 'bn.js';
import { Connection, Keypair, PublicKey, type Transaction } from '@solana/web3.js';
import { NATIVE_MINT } from '@solana/spl-token';
import { LAUNCH_CLUSTER, type LaunchCluster } from '../launch/cluster';
import {
  DynamicBondingCurveClient,
  deriveDbcPoolAddress,
  type ConfigParameters,
  type MigrateToDammV2Response,
} from '@meteora-ag/dynamic-bonding-curve-sdk';

/** SV151 — the only quote mint the launchpad will ever pair against. */
export const SV151_MINT = new PublicKey('SV151D5pjygAKA8aJJcKzm4wFnRX5G92Fye94jQJk7g');

/** DBC program ID (identical on mainnet + devnet). */
export const DBC_PROGRAM_ID = new PublicKey('dbcij3LWUppWqq96dh6gJWwBifmcGfLSB5D4DuSMaqN');

/** Pool authority PDA (deployed). */
export const DBC_POOL_AUTHORITY = new PublicKey('FhVo3mqL8PW5pH5U2CN4XE33DokiyZnUwuGpH2hmHLuM');

const MISSING_DBC_CONFIG =
  'NEXT_PUBLIC_DBC_CONFIG is not set. Create the launchpad PoolConfig once (apps/web/scripts/create-launchpad-config.ts) and set NEXT_PUBLIC_DBC_CONFIG to that pubkey. Product launches use createPool against that shared config — do not create a new config per token.';

/**
 * Quote mint per cluster: SV151 on mainnet; native SOL on devnet (SV151 doesn't
 * exist there — the DBC SDK wraps/unwraps SOL itself), unless a substitute
 * SV151 test token is set via NEXT_PUBLIC_SV151_MINT.
 */
export function getQuoteMint(cluster: LaunchCluster): PublicKey {
  if (cluster === 'devnet') {
    const dev = process.env.NEXT_PUBLIC_SV151_MINT;
    if (dev && dev !== 'SV151D5pjygAKA8aJJcKzm4wFnRX5G92Fye94jQJk7g') {
      return new PublicKey(dev);
    }
    return NATIVE_MINT;
  }
  return SV151_MINT;
}

/**
 * Devnet launchpad PoolConfig (test SOL quote, fee claimer = the devnet reserve
 * wallet). Public addresses — created once by scripts/create-launchpad-config.ts.
 */
export const DEVNET_DBC_CONFIG = '76HQqadT2GWfVd9SsRCZ2Lgjy2bpfqvivSxbDKYcSHbZ';
/** Derived from the vault key — see loadDevnetReserveKeypair() in lib/server/vault.ts. */
export const DEVNET_RESERVE_WALLET = new PublicKey('C9JgatFCsr9XhKQg1y1aRwj6narQHNVZXkaeQGLZeLyD');

function configEnv(cluster: LaunchCluster): string {
  return cluster === 'devnet'
    ? (process.env.NEXT_PUBLIC_DBC_CONFIG_DEVNET?.trim() || DEVNET_DBC_CONFIG)
    : (process.env.NEXT_PUBLIC_DBC_CONFIG?.trim() ?? '');
}

/** True when the partner PoolConfig pubkey is present (non-empty). */
export function hasLaunchpadConfig(cluster: LaunchCluster = LAUNCH_CLUSTER): boolean {
  return Boolean(configEnv(cluster));
}

/** Fee claimer + leftover receiver for the partner PoolConfig (public treasury). */
export const DEFAULT_TREASURY_WALLET = new PublicKey('21vUy4XiTRGhrRF7EwaagRHspvk6zQzzfWahuPXpTwEo');

/** Treasury used as `feeClaimer` + `leftoverReceiver` on `createConfig`. */
export function getLaunchpadTreasuryWallet(): PublicKey {
  const raw = (process.env.TREASURY_WALLET ?? process.env.NEXT_PUBLIC_TREASURY_WALLET ?? '').trim();
  return raw ? new PublicKey(raw) : DEFAULT_TREASURY_WALLET;
}

/**
 * PoolConfig `feeClaimer`: the card-reserve hot wallet when RESERVE_WALLET is set
 * (so the server can claim each coin's fees and auto-buy its card), else the treasury.
 */
export function getLaunchpadFeeClaimer(cluster: LaunchCluster = LAUNCH_CLUSTER): PublicKey {
  if (cluster === 'devnet') return DEVNET_RESERVE_WALLET;
  const raw = process.env.RESERVE_WALLET?.trim();
  return raw ? new PublicKey(raw) : getLaunchpadTreasuryWallet();
}

/** The cluster's PoolConfig when set and parseable; does not throw. */
export function peekLaunchpadConfig(cluster: LaunchCluster = LAUNCH_CLUSTER): PublicKey | null {
  const raw = configEnv(cluster);
  if (!raw) return null;
  try {
    return new PublicKey(raw);
  } catch {
    return null;
  }
}

/**
 * Shared launchpad PoolConfig pubkey from `NEXT_PUBLIC_DBC_CONFIG`.
 * Throws if missing — product `/launch` must not send a tx without it.
 */
export function getLaunchpadConfig(): PublicKey {
  const existing = peekLaunchpadConfig();
  if (!existing) {
    throw new Error(MISSING_DBC_CONFIG);
  }
  return existing;
}

/** True when `config` is an on-chain account owned by the DBC program. */
export async function launchpadConfigAccountExists(
  connection: Connection,
  config: PublicKey,
): Promise<boolean> {
  const info = await connection.getAccountInfo(config, 'confirmed');
  return Boolean(info && info.owner.equals(DBC_PROGRAM_ID));
}

/** A lazily-built DBC client bound to a connection. */
export function getDbcClient(connection: Connection): DynamicBondingCurveClient {
  return DynamicBondingCurveClient.create(connection, 'confirmed');
}

/** Derive the DBC virtual-pool address for a (quote, base, sharedConfig) tuple. */
export function derivePoolAddress(quoteMint: PublicKey, baseMint: PublicKey, config: PublicKey): PublicKey {
  return deriveDbcPoolAddress(quoteMint, baseMint, config);
}

/** Input to `createPool` — name/symbol/uri + the shared launchpad config. */
export interface LaunchTokenInput {
  name: string;
  symbol: string;
  /** Off-chain metadata URI (JSON following the Metaplex schema). */
  uri: string;
  /** Connected wallet (payer + poolCreator). */
  payer: PublicKey;
  /** Quote mint (SV151, or a devnet substitute). */
  quoteMint: PublicKey;
  /** Shared partner PoolConfig (from `getLaunchpadConfig`, or a script-created pubkey). */
  config: PublicKey;
  /** Connection used to fetch the recent blockhash for partial signing. */
  connection: Connection;
}

/** Result of a successful launch. */
export interface LaunchTokenResult {
  signature: string;
  config: PublicKey;
  baseMint: PublicKey;
  pool: PublicKey;
}

/**
 * Stamp a recent blockhash so `partialSign` can compile the message. Callers
 * must then `sendRawTransaction` (not `connection.sendTransaction`, which
 * re-fetches a blockhash and drops in-browser signatures).
 */
async function preparePartialSign(
  transaction: Transaction,
  feePayer: PublicKey,
  connection: Connection,
  signers: Keypair[],
): Promise<void> {
  transaction.feePayer = feePayer;
  const { blockhash, lastValidBlockHeight } = await connection.getLatestBlockhash('confirmed');
  transaction.recentBlockhash = blockhash;
  transaction.lastValidBlockHeight = lastValidBlockHeight;
  transaction.partialSign(...signers);
}

export interface ServerPoolInput extends LaunchTokenInput {
  /** Mint keypair created in this process. Never send the secret to a browser. */
  baseMint: Keypair;
  /** Optional dev buy, quote raw units (SV151, 6 decimals). */
  devBuyRaw?: bigint;
  /** Minimum base tokens out for the dev buy, raw units. */
  minimumAmountOut?: bigint;
}

/**
 * Build `createPool` (and an optional first buy) against the shared PoolConfig.
 * Partially signs with the caller-supplied base mint only — not a new config.
 * Product launches call this from a Node route. Node scripts may too.
 */
export async function buildServerPoolTransaction(
  client: DynamicBondingCurveClient,
  input: ServerPoolInput,
): Promise<{ transaction: Transaction; config: PublicKey; baseMint: PublicKey; pool: PublicKey }> {
  const pool = derivePoolAddress(input.quoteMint, input.baseMint.publicKey, input.config);
  const devBuy = input.devBuyRaw ?? 0n;
  const transaction =
    devBuy > 0n
      ? await client.creator.createPoolWithFirstBuy({
          createPoolParam: {
            name: input.name,
            symbol: input.symbol,
            uri: input.uri,
            payer: input.payer,
            poolCreator: input.payer,
            config: input.config,
            baseMint: input.baseMint.publicKey,
          },
          firstBuyParam: {
            buyer: input.payer,
            buyAmount: new BN(devBuy.toString()),
            minimumAmountOut: new BN((input.minimumAmountOut ?? 1n).toString()),
            referralTokenAccount: null,
          },
        })
      : await client.creator.createPool({
          name: input.name,
          symbol: input.symbol,
          uri: input.uri,
          payer: input.payer,
          poolCreator: input.payer,
          config: input.config,
          baseMint: input.baseMint.publicKey,
        });

  await preparePartialSign(transaction, input.payer, input.connection, [input.baseMint]);
  return { transaction, config: input.config, baseMint: input.baseMint.publicKey, pool };
}

/**
 * Browser entry is closed. Mint secrets stay on the server
 * (`POST /api/launch/prepare` → `buildServerPoolTransaction`).
 *
 * Previous in-browser path, kept as reference:
 *
 * export async function buildLaunchTransaction(client, input) {
 *   const baseMintKp = Keypair.generate();
 *   const pool = derivePoolAddress(input.quoteMint, baseMintKp.publicKey, input.config);
 *   const transaction = await client.creator.createPool({
 *     name: input.name, symbol: input.symbol, uri: input.uri,
 *     payer: input.payer, poolCreator: input.payer,
 *     config: input.config, baseMint: baseMintKp.publicKey,
 *   });
 *   await preparePartialSign(transaction, input.payer, input.connection, [baseMintKp]);
 *   return { transaction, config: input.config, baseMint: baseMintKp.publicKey, pool };
 * }
 */
export async function buildLaunchTransaction(
  client: DynamicBondingCurveClient,
  input: LaunchTokenInput,
): Promise<{ transaction: Transaction; config: PublicKey; baseMint: PublicKey; pool: PublicKey }> {
  if (typeof window !== 'undefined') {
    throw new Error(
      'Mint keypairs are not created in the browser. Use POST /api/launch/prepare.',
    );
  }
  // Node-only callers (the devnet script) still need a local mint. The secret
  // stays in this process. Prefer `buildServerPoolTransaction` when the key already exists.
  const baseMint = Keypair.generate();
  return buildServerPoolTransaction(client, { ...input, baseMint });
}

/** Input for the one-time partner `createConfig` (admin / script only). */
export interface CreateLaunchpadConfigInput {
  payer: PublicKey;
  quoteMint: PublicKey;
  connection: Connection;
  configParameters: ConfigParameters;
  feeClaimer?: PublicKey;
  leftoverReceiver?: PublicKey;
}

/**
 * One-time admin helper: `client.partner.createConfig` (not used by LaunchForm).
 * Partially signs the new config Keypair. Print `config` and set
 * `NEXT_PUBLIC_DBC_CONFIG` to it.
 */
export async function buildCreateLaunchpadConfigTransaction(
  client: DynamicBondingCurveClient,
  input: CreateLaunchpadConfigInput,
): Promise<{ transaction: Transaction; config: PublicKey }> {
  const configKp = Keypair.generate();
  const transaction = await client.partner.createConfig({
    ...input.configParameters,
    config: configKp.publicKey,
    feeClaimer: input.feeClaimer ?? input.payer,
    leftoverReceiver: input.leftoverReceiver ?? input.payer,
    quoteMint: input.quoteMint,
    payer: input.payer,
  });

  await preparePartialSign(transaction, input.payer, input.connection, [configKp]);

  return { transaction, config: configKp.publicKey };
}

/**
 * @deprecated One-shot config+pool. Product launches must use `buildLaunchTransaction`
 * (`createPool`) against the shared config. Kept for scripts that need a single-tx
 * bootstrap when no `DBC_CONFIG` exists yet.
 */
export async function buildCreateConfigAndPoolTransaction(
  client: DynamicBondingCurveClient,
  input: LaunchTokenInput & { configParameters: ConfigParameters },
): Promise<{ transaction: Transaction; config: PublicKey; baseMint: PublicKey; pool: PublicKey }> {
  const configKp = Keypair.generate();
  const baseMintKp = Keypair.generate();
  const pool = derivePoolAddress(input.quoteMint, baseMintKp.publicKey, configKp.publicKey);

  const transaction = await client.partner.createConfigAndPool({
    ...input.configParameters,
    config: configKp.publicKey,
    feeClaimer: input.payer,
    leftoverReceiver: input.payer,
    quoteMint: input.quoteMint,
    payer: input.payer,
    preCreatePoolParam: {
      name: input.name,
      symbol: input.symbol,
      uri: input.uri,
      poolCreator: input.payer,
      baseMint: baseMintKp.publicKey,
    },
  });

  await preparePartialSign(transaction, input.payer, input.connection, [configKp, baseMintKp]);

  return { transaction, config: configKp.publicKey, baseMint: baseMintKp.publicKey, pool };
}

/**
 * Build a DAMM v2 migration transaction for a graduated pool. On mainnet Meteora
 * keepers run this automatically once the quote reserve crosses the migration
 * threshold; on devnet it must be triggered manually.
 */
export async function buildMigrateTransaction(
  client: DynamicBondingCurveClient,
  payer: PublicKey,
  pool: PublicKey,
): Promise<MigrateToDammV2Response> {
  return client.migration.migrateToDammV2({
    payer,
    pool,
    dammConfig: new PublicKey('ANP7J7qXgHps9zohVA1VqTk9zv4QmQ5AyGpZ4qESaamV'),
  });
}

/** Graduation status surfaced to the UI. */
export interface GraduationStatus {
  pool: PublicKey;
  baseMint: PublicKey;
  config: PublicKey;
  quoteReserve: string | null;
  migrationQuoteThreshold: string | null;
  migrated: boolean;
  migrationDisabled: boolean;
}

/** Read a virtual pool's graduation state. Best-effort — returns nulls on miss. */
export async function getGraduationStatus(
  connection: Connection,
  pool: PublicKey,
): Promise<GraduationStatus> {
  const client = getDbcClient(connection);
  const virtualPool = (await client.state.getPool(pool)) as { poolState?: unknown } | null;
  const data = (virtualPool?.poolState ?? virtualPool) as unknown as {
    quoteMint?: PublicKey;
    baseMint?: PublicKey;
    config?: PublicKey;
    quoteReserve?: { toString(): string };
    migrationQuoteThreshold?: { toString(): string };
    migrationDisabled?: boolean;
    poolCompleted?: boolean;
  } | null;
  return {
    pool,
    baseMint: data?.baseMint ?? null as unknown as PublicKey,
    config: data?.config ?? null as unknown as PublicKey,
    quoteReserve: data?.quoteReserve ? data.quoteReserve.toString() : null,
    migrationQuoteThreshold: data?.migrationQuoteThreshold
      ? data.migrationQuoteThreshold.toString()
      : null,
    migrated: Boolean(data?.poolCompleted),
    migrationDisabled: Boolean(data?.migrationDisabled),
  };
}
