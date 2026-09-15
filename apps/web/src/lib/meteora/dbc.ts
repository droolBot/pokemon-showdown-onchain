/**
 * Meteora DBC client wrapper for the SV151 launchpad.
 *
 * The quote mint is **locked to SV151** (`SV151D5pjygAKA8aJJcKzm4wFnRX5G92Fye94jQJk7g`).
 * Any connected wallet launches a memecoin paired against SV151 via a single
 * `createConfigAndPool` transaction. The base mint + config are in-browser
 * Keypairs, `partialSign`-ed before the wallet adapter signs + submits — the
 * wallet never sees their secret keys.
 *
 * Everything here is client-side. A server is only needed for metadata URI
 * upload, pool indexing, or running a migration keeper on mainnet.
 */
import { Connection, Keypair, PublicKey, type Transaction } from '@solana/web3.js';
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

/** Devnet override: a substitute SV151 SPL token (set via env for testing). */
export function getQuoteMint(cluster: 'mainnet-beta' | 'devnet'): PublicKey {
  if (cluster === 'devnet') {
    const dev = process.env.NEXT_PUBLIC_SV151_MINT;
    if (dev && dev !== 'SV151D5pjygAKA8aJJcKzm4wFnRX5G92Fye94jQJk7g') {
      return new PublicKey(dev);
    }
  }
  return SV151_MINT;
}

/** A lazily-built DBC client bound to a connection. */
export function getDbcClient(connection: Connection): DynamicBondingCurveClient {
  return DynamicBondingCurveClient.create(connection, 'confirmed');
}

/** Derive the DBC virtual-pool address for a (quote, base, config) tuple. */
export function derivePoolAddress(quoteMint: PublicKey, baseMint: PublicKey, config: PublicKey): PublicKey {
  return deriveDbcPoolAddress(quoteMint, baseMint, config);
}

/** Input to `launchToken` — the UI form fields + curve defaults. */
export interface LaunchTokenInput {
  name: string;
  symbol: string;
  /** Off-chain metadata URI (JSON following the Metaplex schema). */
  uri: string;
  /** Full ConfigParameters from `buildLaunchCurve`. */
  configParameters: ConfigParameters;
  /** Connected wallet (payer + feeClaimer + leftoverReceiver + poolCreator). */
  payer: PublicKey;
  /** Quote mint (SV151, or a devnet substitute). */
  quoteMint: PublicKey;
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
 * Build the `createConfigAndPool` transaction and partially sign it with the
 * freshly-generated config + base-mint Keypairs. Returns the unsigned-but-
 * partial-signed transaction plus the derived addresses; the caller submits it
 * through the wallet adapter (`sendTransaction`).
 */
export async function buildLaunchTransaction(
  client: DynamicBondingCurveClient,
  input: LaunchTokenInput,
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

  transaction.feePayer = input.payer;
  // config + base mint sign in-browser; the wallet signs via the adapter.
  // partialSign needs a compiled message, so set a recent blockhash first.
  const { blockhash, lastValidBlockHeight } = await input.connection.getLatestBlockhash('confirmed');
  transaction.recentBlockhash = blockhash;
  transaction.lastValidBlockHeight = lastValidBlockHeight;
  transaction.partialSign(configKp, baseMintKp);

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
  const virtualPool = await client.state.getPool(pool);
  const data = virtualPool as unknown as {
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
