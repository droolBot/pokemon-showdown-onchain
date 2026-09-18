/**
 * devnet-launch-test.ts — headless keypair e2e for the SV151 launchpad.
 *
 * Flow:
 *   1. Generate (or load) a keypair.
 *   2. Airdrop devnet SOL (or use a local test-validator).
 *   3. If SV151 isn’t on devnet, deploy a substitute SPL token (6 decimals) and
 *      mint the full supply to the payer.
 *   4. Create the payer’s ATA for the quote mint.
 *   5. If `DBC_CONFIG` / `NEXT_PUBLIC_DBC_CONFIG` is set: `createPool` only
 *      (`buildLaunchTransaction`). Else: one-time `createConfig`, print the
 *      pubkey, then `createPool`.
 *   6. Swap quote→base (a first buy).
 *   7. Manually migrateToDammV2 (keepers don’t run on devnet).
 *
 * Prints every address + signature. Use `--dry-run` to simulate without sending.
 *
 * Run:
 *   pnpm --filter @battler/web exec tsx scripts/devnet-launch-test.ts \
 *     --rpc https://api.devnet.solana.com --dry-run
 *
 * (or) npx tsx apps/web/scripts/devnet-launch-test.ts --rpc http://localhost:8899
 */
import { Connection, Keypair, PublicKey, Transaction } from '@solana/web3.js';
import {
  createMint,
  getOrCreateAssociatedTokenAccount,
  mintTo,
} from '@solana/spl-token';
import BN from 'bn.js';
import {
  getDbcClient,
  buildLaunchTransaction,
  buildCreateLaunchpadConfigTransaction,
  buildMigrateTransaction,
} from '../src/lib/meteora/dbc';
import { buildLaunchCurve } from '../src/lib/meteora/curve';

const SV151_MAINNET = 'SV151D5pjygAKA8aJJcKzm4wFnRX5G92Fye94jQJk7g';
const DAMM_V2_CONFIG = new PublicKey('ANP7J7qXgHps9zohVA1VqTk9zv4QmQ5AyGpZ4qESaamV');

interface Args {
  rpc: string;
  dryRun: boolean;
  keypair: string | null;
}

function parseArgs(): Args {
  const a = process.argv.slice(2);
  const rpc = a[a.indexOf('--rpc') + 1] ?? 'https://api.devnet.solana.com';
  const dryRun = a.includes('--dry-run');
  const kpIdx = a.indexOf('--keypair');
  const keypair = kpIdx >= 0 ? a[kpIdx + 1]! : null;
  return { rpc, dryRun, keypair };
}

function existingConfigPubkey(): PublicKey | null {
  const raw = (process.env.DBC_CONFIG ?? process.env.NEXT_PUBLIC_DBC_CONFIG ?? '').trim();
  return raw ? new PublicKey(raw) : null;
}

async function airdrop(connection: Connection, payer: PublicKey): Promise<void> {
  const sig = await connection.requestAirdrop(payer, 2 * 1_000_000_000);
  await connection.confirmTransaction(sig, 'confirmed');
  console.log(`  airdrop: 2 SOL → ${payer.toBase58()}  sig=${sig}`);
}

async function ensureQuoteMint(connection: Connection, payer: Keypair): Promise<PublicKey> {
  // Is SV151 deployed on this cluster?
  try {
    const info = await connection.getParsedAccountInfo(new PublicKey(SV151_MAINNET));
    if (info.value) {
      console.log(`  SV151 found on cluster: ${SV151_MAINNET}`);
      return new PublicKey(SV151_MAINNET);
    }
  } catch {
    /* fall through */
  }
  // Deploy a substitute SPL token (6 decimals).
  console.log('  SV151 not on cluster — deploying a devnet substitute…');
  const mint = await createMint(connection, payer, payer.publicKey, payer.publicKey, 6);
  const ata = await getOrCreateAssociatedTokenAccount(connection, payer, mint, payer.publicKey);
  await mintTo(connection, payer, mint, ata.address, payer, 1_000_000_000_000);
  console.log(`  substitute SV151 mint: ${mint.toBase58()}`);
  console.log(`  payer ATA: ${ata.address.toBase58()}  (minted 1,000,000 substitute SV151)`);
  return mint;
}

async function sendOrSimulate(
  connection: Connection,
  tx: Transaction,
  extraSigners: Keypair[],
  dryRun: boolean,
  label: string,
): Promise<string> {
  const { blockhash, lastValidBlockHeight } = await connection.getLatestBlockhash('confirmed');
  if (!tx.recentBlockhash) {
    tx.recentBlockhash = blockhash;
    tx.lastValidBlockHeight = lastValidBlockHeight;
  }
  if (!tx.feePayer) tx.feePayer = extraSigners[0]?.publicKey;
  // Use partialSign + sendRawTransaction (NOT connection.sendTransaction, which re-fetches a
  // blockhash and recompiles, dropping in-browser partial signatures like config/baseMint).
  for (const s of extraSigners) tx.partialSign(s);
  const raw = tx.serialize();
  if (dryRun) {
    const sim = await connection.simulateTransaction(raw);
    console.log(`  [sim] ${label}: logs=${sim.value.logs?.length ?? 0} unitsConsumed=${sim.value.unitsConsumed ?? '?'}`);
    if (sim.value.err) console.log(`  [sim] ${label} ERROR: ${JSON.stringify(sim.value.err)}`);
    return 'SIMULATED';
  }
  const sig = await connection.sendRawTransaction(raw, { skipPreflight: false });
  await connection.confirmTransaction({ signature: sig, blockhash: tx.recentBlockhash!, lastValidBlockHeight: tx.lastValidBlockHeight! }, 'confirmed');
  console.log(`  ${label} sig=${sig}`);
  return sig;
}

async function main(): Promise<void> {
  const args = parseArgs();
  console.log(`SV151 devnet launch test — rpc=${args.rpc} dryRun=${args.dryRun}`);

  const connection = new Connection(args.rpc, 'confirmed');
  const payer = Keypair.generate();
  console.log(`payer: ${payer.publicKey.toBase58()}`);

  // 1. Fund the payer.
  try {
    await airdrop(connection, payer.publicKey);
  } catch (e) {
    console.log(`  airdrop failed (rate-limited?): ${e instanceof Error ? e.message : e}`);
    console.log('  → assuming an already-funded keypair or a local test-validator.');
  }

  // 2. Ensure a quote mint (SV151 or a devnet substitute).
  const quoteMint = await ensureQuoteMint(connection, payer);
  process.env.NEXT_PUBLIC_SV151_MINT = quoteMint.toBase58(); // for getQuoteMint()

  const client = getDbcClient(connection);
  const curveDefaults = () =>
    buildLaunchCurve({
      totalTokenSupply: 1_000_000_000_000,
      tokenBaseDecimal: 6,
      tokenQuoteDecimal: 6,
      initialMarketCap: 5_000,
      migrationMarketCap: 100_000,
      baseFeeBps: 100,
      creatorTradingFeePercentage: 50,
      migrationFeePercentage: 0,
    });

  let config = existingConfigPubkey();
  if (config) {
    console.log(`\n[3a] using existing DBC_CONFIG: ${config.toBase58()}`);
  } else {
    console.log('\n[3a] DBC_CONFIG unset — createConfig once (buildLaunchCurve defaults)…');
    const { transaction: configTx, config: newConfig } = await buildCreateLaunchpadConfigTransaction(client, {
      payer: payer.publicKey,
      quoteMint,
      connection,
      configParameters: curveDefaults(),
    });
    config = newConfig;
    console.log(`  config pubkey (save this): ${config.toBase58()}`);
    await sendOrSimulate(connection, configTx, [payer], args.dryRun, 'createConfig');
  }

  // 3b. launchToken — createPool against the shared config (base mint only).
  console.log('\n[3b] launchToken (Meteora DBC createPool, quote=SV151, shared config)…');
  const { transaction: launchTx, baseMint, pool } = await buildLaunchTransaction(client, {
    name: 'Devnet Test Coin',
    symbol: 'DTC',
    uri: 'data:application/json,{"name":"Devnet Test Coin","symbol":"DTC"}',
    payer: payer.publicKey,
    quoteMint,
    config,
    connection,
  });
  console.log(`  config:   ${config.toBase58()}`);
  console.log(`  baseMint: ${baseMint.toBase58()}`);
  console.log(`  pool:     ${pool.toBase58()}`);
  await sendOrSimulate(connection, launchTx, [payer], args.dryRun, 'launchToken');

  // 4. Swap — first buy (quote → base).
  console.log('\n[4] swap (first buy, quote→base)…');
  try {
    const payerQuoteAta = await getOrCreateAssociatedTokenAccount(connection, payer, quoteMint, payer.publicKey);
    const swapTx = await client.pool.swap({
      owner: payer.publicKey,
      pool,
      amountIn: new BN(10_000_000), // 10 substitute SV151
      minimumAmountOut: new BN(0),
      swapBaseForQuote: false, // quote → base
      referralTokenAccount: payerQuoteAta.address,
    });
    await sendOrSimulate(connection, swapTx, [payer], args.dryRun, 'swap');
  } catch (e) {
    console.log(`  swap failed: ${e instanceof Error ? e.message : e}`);
  }

  // 5. Manual migrateToDammV2 (keepers don’t run on devnet).
  console.log('\n[5] migrateToDammV2 (manual)…');
  try {
    const { transaction: migrateTx, firstPositionNftKeypair, secondPositionNftKeypair } =
      await buildMigrateTransaction(client, payer.publicKey, pool);
    console.log(`  firstPositionNft:  ${firstPositionNftKeypair.publicKey.toBase58()}`);
    console.log(`  secondPositionNft: ${secondPositionNftKeypair.publicKey.toBase58()}`);
    await sendOrSimulate(
      connection,
      migrateTx,
      [payer, firstPositionNftKeypair, secondPositionNftKeypair],
      args.dryRun,
      'migrateToDammV2',
    );
  } catch (e) {
    console.log(`  migrateToDammV2 failed: ${e instanceof Error ? e.message : e}`);
    console.log('  (expected if the pool has not crossed the migration quote threshold).');
  }

  console.log('\n--- summary ---');
  console.log(`payer:    ${payer.publicKey.toBase58()}`);
  console.log(`quoteMint: ${quoteMint.toBase58()}`);
  console.log(`config:   ${config.toBase58()}`);
  console.log(`baseMint: ${baseMint.toBase58()}`);
  console.log(`pool:     ${pool.toBase58()}`);
  console.log(`dammV2Config: ${DAMM_V2_CONFIG.toBase58()}`);
  console.log('done.');
}

main().catch((e) => {
  console.error('devnet-launch-test fatal:', e instanceof Error ? e.stack ?? e.message : e);
  process.exit(1);
});
