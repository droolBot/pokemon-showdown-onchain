/**
 * Live DEVNET check of the card market + a coin's card reserve, end to end.
 * Spends ~0.25 test SOL from the vault (two script wallets in .runtime/ keep
 * their leftovers for the next run). Nothing real is bought.
 *
 *  1. house print: wallet A buys the cheapest Charizard print (payment + mint in one tx)
 *  2. player sale: A lists it, B buys it (B pays A −2% + fee, the listing escrow hands the card over)
 *  3. cancel: B lists it high and cancels — the escrow returns it
 *  4. B lists it at the minimum so the reserve has something to buy
 *  5. launchpad: A launches a Charizard coin (prepare/submit routes), B buys + sells it (swap route)
 *  6. reserve: one cycle claims the coin's fees, sends half to the treasury, buys B's Charizard
 *
 * Needs Postgres + Redis + the web app (`pnpm dev`) running. From apps/web:
 *   pnpm exec tsx --env-file=.env.local scripts/devnet-market-e2e.ts
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { Keypair, PublicKey, SystemProgram, Transaction, type Connection } from '@solana/web3.js';
import { confirmCnftOwner } from '@battler/settlement';
import { loadDevnetReserveKeypair, loadVaultKeypair } from '../src/lib/server/vault';
import {
  activateListing,
  buildListTx,
  buildOfferBuy,
  cancelListing,
  listingEscrow,
  marketContext,
  searchOffers,
  settleOfferBuy,
} from '../src/lib/server/cardMarket';
import { cheapestOffer, splitSale } from '../src/lib/market/devnetOffers';
import { confirmSignature } from '../src/lib/launch/readMarkets';
import { runReserveCycle } from '../src/lib/server/cardReserve';
import { getLaunch } from '../src/lib/launch/padStore';

const WEB = process.env.E2E_WEB ?? 'http://localhost:3000';
const TARGET = 'Charizard';
const m = marketContext();
const conn: Connection = m.connection;
const vault = loadVaultKeypair()!;
const reserveKp = loadDevnetReserveKeypair()!;

const step = (s: string) => console.log(`\n▶ ${s}`);
const ok = (s: string) => console.log(`  ✓ ${s}`);
function check(cond: unknown, msg: string): asserts cond {
  if (!cond) throw new Error(`FAILED: ${msg}`);
}

function wallet(name: string): Keypair {
  const file = `../../.runtime/e2e-${name}.json`;
  if (existsSync(file)) return Keypair.fromSecretKey(Uint8Array.from(JSON.parse(readFileSync(file, 'utf8'))));
  const kp = Keypair.generate();
  writeFileSync(file, JSON.stringify([...kp.secretKey]));
  return kp;
}

async function send(tx: Transaction, ...signers: Keypair[]): Promise<string> {
  tx.partialSign(...signers);
  const sig = await conn.sendRawTransaction(tx.serialize(), { maxRetries: 3 });
  await confirmSignature(conn, sig);
  return sig;
}

async function fund(kp: Keypair, lamports: number) {
  const bal = await conn.getBalance(kp.publicKey, 'confirmed');
  if (bal >= lamports) return;
  const { blockhash } = await conn.getLatestBlockhash('confirmed');
  const tx = new Transaction({ feePayer: vault.publicKey, recentBlockhash: blockhash }).add(
    SystemProgram.transfer({ fromPubkey: vault.publicKey, toPubkey: kp.publicKey, lamports: lamports - bal }),
  );
  await send(tx, vault);
}

async function owns(assetId: string, owner: PublicKey) {
  for (let i = 0; i < 10; i++) {
    if (await confirmCnftOwner(m.rpcUrl, assetId, owner.toBase58())) return true;
    await new Promise((r) => setTimeout(r, 2000));
  }
  return false;
}

async function post<T>(path: string, body: unknown): Promise<T> {
  const r = await fetch(`${WEB}${path}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  const json = (await r.json()) as T & { error?: string };
  if (!r.ok) throw new Error(`${path} → ${r.status} ${json.error ?? ''}`);
  return json;
}

const b64tx = (b64: string) => Transaction.from(Buffer.from(b64, 'base64'));

async function main() {
  const A = wallet('a');
  const B = wallet('b');
  console.log('A', A.publicKey.toBase58(), '\nB', B.publicKey.toBase58(), '\nreserve', reserveKp.publicKey.toBase58());

  step('fund script wallets from the vault');
  await fund(A, 120_000_000);
  await fund(B, 80_000_000);
  ok('A ≥ 0.12 SOL, B ≥ 0.08 SOL');

  step('1. house print: A buys the cheapest Charizard print');
  const prints = (await searchOffers(TARGET)).filter((o) => o.kind === 'print');
  const print = cheapestOffer(prints, TARGET);
  check(print, 'a Charizard print is on offer');
  const built = await buildOfferBuy('print', print.ref, A.publicKey);
  const printSig = await send(built.tx, A);
  const printed = await settleOfferBuy({ kind: 'print', ref: print.ref, buyer: A.publicKey.toBase58(), signature: printSig, assetId: built.assetId });
  check(await owns(printed.assetId, A.publicKey), 'A owns the printed card');
  ok(`${print.name} for ${print.priceLamports / 1e9} SOL → ${printed.assetId} (${printSig})`);
  const meta = await fetch(`${WEB}/api/market/card-meta/${print.ref}`).then((r) => r.json() as Promise<{ image?: string }>);
  check(meta.image, 'card-meta route serves the image');
  ok('card-meta JSON served');

  step('2. player sale: A lists it at 0.002 SOL, B buys');
  const list = await buildListTx(printed.assetId, A.publicKey.toBase58(), 2_000_000);
  await send(list.tx, A);
  const live = await activateListing(list.listing.id, A.publicKey.toBase58());
  check(live.status === 'active', 'listing is active');
  check(await owns(printed.assetId, listingEscrow(list.listing.id).publicKey), 'the listing escrow holds the card');
  const aBefore = await conn.getBalance(A.publicKey, 'confirmed');
  const buy = await buildOfferBuy('player', list.listing.id, B.publicKey);
  const saleSig = await send(buy.tx, B);
  await settleOfferBuy({ kind: 'player', ref: list.listing.id, buyer: B.publicKey.toBase58(), signature: saleSig, assetId: printed.assetId });
  check(await owns(printed.assetId, B.publicKey), 'B owns the card');
  const aGain = (await conn.getBalance(A.publicKey, 'confirmed')) - aBefore;
  check(aGain === splitSale(2_000_000).seller, `A received ${aGain}, expected ${splitSale(2_000_000).seller}`);
  ok(`B bought it; A got ${aGain / 1e9} SOL (${saleSig})`);

  step('3. cancel: B lists at 0.05 SOL and cancels');
  const l2 = await buildListTx(printed.assetId, B.publicKey.toBase58(), 50_000_000);
  await send(l2.tx, B);
  await activateListing(l2.listing.id, B.publicKey.toBase58());
  const back = await cancelListing(l2.listing.id, B.publicKey.toBase58());
  check(await owns(printed.assetId, B.publicKey), 'card returned to B');
  ok(`returned (${back.returnSignature})`);

  step('4. B lists it at 0.001 SOL for the reserve to find');
  const l3 = await buildListTx(printed.assetId, B.publicKey.toBase58(), 1_000_000);
  await send(l3.tx, B);
  await activateListing(l3.listing.id, B.publicKey.toBase58());
  ok(`listing ${l3.listing.id} active`);

  step('5. launch a Charizard coin, then trade it');
  const prep = await post<{ tx: string; mint: string; pool: string }>('/api/launch/prepare', {
    name: 'E2E Charizard',
    symbol: 'E2ECZ',
    description: 'devnet end-to-end test coin',
    payer: A.publicKey.toBase58(),
    devBuy: 0.04,
    reserveTarget: TARGET,
  });
  const launchTx = b64tx(prep.tx);
  launchTx.partialSign(A);
  await post('/api/launch/submit', { mint: prep.mint, signedTx: launchTx.serialize().toString('base64') });
  ok(`coin ${prep.mint} live (pool ${prep.pool})`);
  for (const [side, amount] of [['buy', 0.04]] as const) {
    const s = await post<{ tx: string }>('/api/launch/swap', { mint: prep.mint, side, amount, owner: B.publicKey.toBase58() });
    const t = b64tx(s.tx);
    t.partialSign(B);
    const r = await post<{ signature: string }>('/api/launch/swap', { mint: prep.mint, signedTx: t.serialize().toString('base64') });
    ok(`B ${side} ${amount} SOL (${r.signature})`);
  }
  const held = await conn.getParsedTokenAccountsByOwner(B.publicKey, { mint: new PublicKey(prep.mint) });
  const tokens = held.value[0]?.account.data.parsed.info.tokenAmount.uiAmount as number;
  const s = await post<{ tx: string }>('/api/launch/swap', { mint: prep.mint, side: 'sell', amount: tokens, owner: B.publicKey.toBase58() });
  const t = b64tx(s.tx);
  t.partialSign(B);
  const sold = await post<{ signature: string }>('/api/launch/swap', { mint: prep.mint, signedTx: t.serialize().toString('base64') });
  ok(`B sold ${tokens} tokens (${sold.signature})`);

  step('6. one reserve cycle: claim fees, pay the treasury half, buy the card');
  await runReserveCycle();
  const reserve = (await getLaunch(prep.mint))?.reserve;
  console.log('  reserve:', JSON.stringify(reserve));
  check(reserve && BigInt(reserve.platformRaw) > 0n, 'treasury got its half of the fees');
  check(reserve.cards.length === 1, 'the reserve bought one card');
  check(await owns(reserve.cards[0]!.mint, reserveKp.publicKey), 'the reserve wallet owns the card');
  ok(`reserve holds ${reserve.cards[0]!.name} (${reserve.cards[0]!.signature})`);

  // The web app keeps the launch store in memory per process and this cycle ran here,
  // so its coin page shows the card once it reloads the store (restart it). In
  // production the loop runs inside the web process, so the page updates at once.
  console.log(`\nALL GOOD — coin page: ${WEB}/token/${prep.mint} (restart the web app to see the card there)`);
}

main().then(
  () => process.exit(0),
  (e) => {
    console.error(e);
    process.exit(1);
  },
);
