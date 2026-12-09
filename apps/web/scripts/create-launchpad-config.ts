/**
 * create-launchpad-config.ts — one-time partner `createConfig` for the SV151 launchpad.
 *
 * Same params as POST /api/launch/config (`buildLaunchpadConfigParameters` =
 * PerpsPad SOL standard knobs, SV151 quote + treasury claimer).
 * Signs with `LAUNCHPAD_AUTHORITY` (env) or `--keypair`. feeClaimer + leftover
 * receiver = `TREASURY_WALLET`. Idempotent if `NEXT_PUBLIC_DBC_CONFIG` exists
 * on-chain. Does not run from CI — operators invoke this (or the admin route).
 *
 * After a successful create, set Railway `NEXT_PUBLIC_DBC_CONFIG` and rebuild
 * (Next inlines NEXT_PUBLIC_* at build time).
 *
 * Run:
 *   pnpm --filter @battler/web exec tsx scripts/create-launchpad-config.ts \
 *     --rpc https://api.mainnet-beta.solana.com --mainnet --dry-run
 *
 *   # broadcast (operator only):
 *   pnpm --filter @battler/web exec tsx scripts/create-launchpad-config.ts \
 *     --rpc https://api.mainnet-beta.solana.com --mainnet
 */
import { Connection, Keypair, Transaction, VersionedTransaction } from '@solana/web3.js';
import * as fs from 'node:fs';
import { keypairFromSecret } from '@battler/settlement';
import {
  buildCreateLaunchpadConfigTransaction,
  getDbcClient,
  getLaunchpadFeeClaimer,
  getLaunchpadTreasuryWallet,
  getQuoteMint,
  launchpadConfigAccountExists,
  peekLaunchpadConfig,
} from '../src/lib/meteora/dbc';
import { buildLaunchpadConfigParameters } from '../src/lib/meteora/curve';

function parseArgs() {
  const a = process.argv.slice(2);
  const rpc = a.includes('--rpc') ? a[a.indexOf('--rpc') + 1]! : process.env.NEXT_PUBLIC_RPC ?? 'https://api.devnet.solana.com';
  const kpIdx = a.indexOf('--keypair');
  const keypair = kpIdx >= 0 ? a[kpIdx + 1]! : null;
  const dryRun = a.includes('--dry-run');
  const cluster: 'mainnet-beta' | 'devnet' = a.includes('--mainnet') ? 'mainnet-beta' : 'devnet';
  return { rpc, keypair, dryRun, cluster };
}

function loadAuthority(keypairPath: string | null): Keypair {
  const env = process.env.LAUNCHPAD_AUTHORITY?.trim();
  if (env) return keypairFromSecret(env);
  if (keypairPath && fs.existsSync(keypairPath)) {
    return Keypair.fromSecretKey(Uint8Array.from(JSON.parse(fs.readFileSync(keypairPath, 'utf8'))));
  }
  throw new Error('Set LAUNCHPAD_AUTHORITY (base58 or JSON byte array) or pass --keypair <json>');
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
    const sim = await connection.simulateTransaction(VersionedTransaction.deserialize(raw), { sigVerify: true });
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
  const existing = peekLaunchpadConfig(args.cluster);
  if (existing && (await launchpadConfigAccountExists(connection, existing))) {
    console.log(`already on-chain: ${existing.toBase58()}`);
    console.log(`NEXT_PUBLIC_DBC_CONFIG=${existing.toBase58()}`);
    return;
  }

  const payer = loadAuthority(args.keypair);
  const quoteMint = getQuoteMint(args.cluster);
  const treasury = getLaunchpadTreasuryWallet();

  console.log(`create-launchpad-config — rpc=${args.rpc} dryRun=${args.dryRun} cluster=${args.cluster}`);
  console.log(`payer (LAUNCHPAD_AUTHORITY): ${payer.publicKey.toBase58()}`);
  console.log(`quoteMint: ${quoteMint.toBase58()}`);
  console.log(`feeClaimer: ${getLaunchpadFeeClaimer(args.cluster).toBase58()} · leftoverReceiver: ${treasury.toBase58()}`);
  console.log('DBC program: dbcij3LWUppWqq96dh6gJWwBifmcGfLSB5D4DuSMaqN');

  const client = getDbcClient(connection);
  const { transaction, config } = await buildCreateLaunchpadConfigTransaction(client, {
    payer: payer.publicKey,
    quoteMint,
    connection,
    configParameters: buildLaunchpadConfigParameters(args.cluster),
    feeClaimer: getLaunchpadFeeClaimer(args.cluster),
    leftoverReceiver: treasury,
  });

  console.log(`config (set NEXT_PUBLIC_DBC_CONFIG to this): ${config.toBase58()}`);
  await sendOrSimulate(connection, transaction, [payer], args.dryRun, 'createConfig');

  console.log('\n--- summary ---');
  console.log(`NEXT_PUBLIC_DBC_CONFIG=${config.toBase58()}`);
  console.log('done.');
}

main().catch((e) => {
  console.error('create-launchpad-config fatal:', e instanceof Error ? e.stack ?? e.message : e);
  process.exit(1);
});
