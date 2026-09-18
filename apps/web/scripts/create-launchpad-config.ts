/**
 * create-launchpad-config.ts — one-time partner `createConfig` for the SV151 launchpad.
 *
 * Creates a reusable Meteora DBC PoolConfig with `buildLaunchCurve` defaults
 * (1T supply, 0 migration fee, partner LP lock 100%, numberOfPeriod 0,
 * migratedPoolFee 100 bps). Print the config pubkey and set:
 *   NEXT_PUBLIC_DBC_CONFIG=<pubkey>
 *
 * Product `/launch` then uses `createPool` against this config — never
 * `createConfigAndPool` per token.
 *
 * Run:
 *   pnpm --filter @battler/web exec tsx scripts/create-launchpad-config.ts \
 *     --rpc https://api.devnet.solana.com --keypair /tmp/sv151-devnet-payer.json
 */
import { Connection, Keypair, Transaction } from '@solana/web3.js';
import * as fs from 'node:fs';
import {
  buildCreateLaunchpadConfigTransaction,
  getDbcClient,
  getQuoteMint,
  SV151_MINT,
} from '../src/lib/meteora/dbc';
import { buildLaunchCurve } from '../src/lib/meteora/curve';

function parseArgs() {
  const a = process.argv.slice(2);
  const rpc = a.includes('--rpc') ? a[a.indexOf('--rpc') + 1]! : 'https://api.devnet.solana.com';
  const kpIdx = a.indexOf('--keypair');
  const keypair = kpIdx >= 0 ? a[kpIdx + 1]! : '/tmp/sv151-devnet-payer.json';
  const dryRun = a.includes('--dry-run');
  const cluster: 'mainnet-beta' | 'devnet' = a.includes('--mainnet') ? 'mainnet-beta' : 'devnet';
  return { rpc, keypair, dryRun, cluster };
}

function loadPayer(path: string): Keypair {
  if (!fs.existsSync(path)) {
    throw new Error(`keypair file not found: ${path}`);
  }
  return Keypair.fromSecretKey(Uint8Array.from(JSON.parse(fs.readFileSync(path, 'utf8'))));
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
  for (const s of extraSigners) tx.partialSign(s);
  const raw = tx.serialize();
  if (dryRun) {
    const sim = await connection.simulateTransaction(raw);
    console.log(`  [sim] ${label}: logs=${sim.value.logs?.length ?? 0} unitsConsumed=${sim.value.unitsConsumed ?? '?'}`);
    if (sim.value.err) console.log(`  [sim] ${label} ERROR: ${JSON.stringify(sim.value.err)}`);
    return 'SIMULATED';
  }
  const sig = await connection.sendRawTransaction(raw, { skipPreflight: false });
  await connection.confirmTransaction(
    { signature: sig, blockhash: tx.recentBlockhash!, lastValidBlockHeight: tx.lastValidBlockHeight! },
    'confirmed',
  );
  console.log(`  ${label} sig=${sig}`);
  return sig;
}

async function main(): Promise<void> {
  const args = parseArgs();
  const connection = new Connection(args.rpc, 'confirmed');
  const payer = loadPayer(args.keypair);
  const quoteMint = args.cluster === 'devnet' && process.env.NEXT_PUBLIC_SV151_MINT
    ? getQuoteMint('devnet')
    : SV151_MINT;

  console.log(`create-launchpad-config — rpc=${args.rpc} dryRun=${args.dryRun}`);
  console.log(`payer: ${payer.publicKey.toBase58()}`);
  console.log(`quoteMint: ${quoteMint.toBase58()}`);
  console.log('DBC program: dbcij3LWUppWqq96dh6gJWwBifmcGfLSB5D4DuSMaqN');

  const client = getDbcClient(connection);
  const configParameters = buildLaunchCurve({
    totalTokenSupply: 1_000_000_000_000,
    tokenBaseDecimal: 6,
    tokenQuoteDecimal: 6,
    initialMarketCap: 5_000,
    migrationMarketCap: 100_000,
    baseFeeBps: 100,
    creatorTradingFeePercentage: 50,
    migrationFeePercentage: 0,
  });

  const { transaction, config } = await buildCreateLaunchpadConfigTransaction(client, {
    payer: payer.publicKey,
    quoteMint,
    connection,
    configParameters,
  });

  console.log(`config (set NEXT_PUBLIC_DBC_CONFIG to this): ${config.toBase58()}`);
  await sendOrSimulate(connection, transaction, [payer], args.dryRun, 'createConfig');

  console.log('\n--- summary ---');
  console.log(`NEXT_PUBLIC_DBC_CONFIG=${config.toBase58()}`);
  console.log(`DBC_CONFIG=${config.toBase58()}`);
  console.log('done.');
}

main().catch((e) => {
  console.error('create-launchpad-config fatal:', e instanceof Error ? e.stack ?? e.message : e);
  process.exit(1);
});
