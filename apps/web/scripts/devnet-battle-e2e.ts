/**
 * Live DEVNET check of battles and card trades, end to end, through the real battle server.
 * Spends ~0.1 test SOL from the vault (script wallets in .runtime/ keep leftovers). Nothing real.
 *
 *  1. cards: C buys two house prints, D buys one; both save a team
 *  2. SOL wager: random match, both stake to escrow, battle to the end, winner paid pot − fee;
 *     the battle's MagicBlock record comes back to devnet and matches the signed log
 *  3. card wager: C challenges D for one of C's cards; the card goes into escrow, then to the winner
 *  4. Wonder Trade: a forged join (a card the vault holds + an unrelated signature) is refused,
 *     then C and D each deposit a card and the escrow swaps them
 *  5. replay: C reuses its old SOL deposit for a new match → refused; D's stake is refunded on void
 *
 * Needs Postgres + Redis + the web app (`pnpm dev`) + the battle service running. From apps/web:
 *   pnpm exec tsx --env-file=.env.local scripts/devnet-battle-e2e.ts
 */
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { Keypair, PublicKey, SystemProgram, Transaction } from '@solana/web3.js';
import { io, type Socket } from 'socket.io-client';
import jwt from 'jsonwebtoken';
import { confirmCnftOwner } from '@battler/settlement';
import { loadVaultKeypair } from '../src/lib/server/vault';
import { buildOfferBuy, marketContext, searchOffers, settleOfferBuy } from '../src/lib/server/cardMarket';
import { confirmSignature } from '../src/lib/launch/readMarkets';

const WEB = process.env.E2E_WEB ?? 'http://localhost:3000';
const WS = process.env.NEXT_PUBLIC_WS_URL ?? 'http://localhost:3001';
const SECRET = process.env.JWT_SECRET!;
const STAKE = 2_000_000; // 0.002 test SOL
const m = marketContext();
const conn = m.connection;
const vault = loadVaultKeypair()!;

const step = (s: string) => console.log(`\n▶ ${s}`);
const ok = (s: string) => console.log(`  ✓ ${s}`);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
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
  await send(new Transaction({ feePayer: vault.publicKey, recentBlockhash: blockhash }).add(
    SystemProgram.transfer({ fromPubkey: vault.publicKey, toPubkey: kp.publicKey, lamports: lamports - bal }),
  ), vault);
}

async function owns(assetId: string, owner: PublicKey) {
  for (let i = 0; i < 15; i++) {
    if (await confirmCnftOwner(m.rpcUrl, assetId, owner.toBase58())) return true;
    await sleep(2000);
  }
  return false;
}

/** A trainer: wallet + API token + a live socket that plays every battle request with 'default'. */
type Trainer = ReturnType<typeof trainer>;
function trainer(label: string, kp: Keypair) {
  const pubkey = kp.publicKey.toBase58();
  const token = jwt.sign({ pubkey }, SECRET, { algorithm: 'HS256', expiresIn: 3600 });
  const api = async <T>(path: string, init: RequestInit = {}): Promise<T> => {
    const r = await fetch(`${WEB}${path}`, { ...init, headers: { Authorization: `Bearer ${token}`, 'content-type': 'application/json' } });
    const j = (await r.json()) as T & { error?: string };
    if (!r.ok) throw new Error(`${label} ${path} → ${r.status} ${j.error ?? ''}`);
    return j;
  };
  const socket: Socket = io(WS, { auth: { token }, transports: ['websocket'] });
  const t = { label, kp, pubkey, api, socket, ended: null as null | { winner: string | null; matchId?: string; record?: string }, errors: [] as string[], updates: [] as string[] };
  let last = '';
  socket.on('battle:error', (p: { message: string }) => t.errors.push(p.message));
  socket.on('wager:deposit-update', (p: { message?: string }) => { if (p.message) t.updates.push(p.message); });
  socket.on('negotiation:locked', (p: { roomId: string }) => socket.emit('battle:join', { roomId: p.roomId }));
  socket.on('battle:request', (p: { roomId: string; request: unknown }) => {
    const sig = JSON.stringify(p.request);
    if (sig === last) return; // the attach replays the live request
    last = sig;
    socket.emit('battle:choice', { roomId: p.roomId, choice: 'default' });
  });
  socket.on('battle:end', (p: { winner: string | null; matchId: string; record?: string }) => { t.ended = p; });
  return t;
}

async function until<T>(what: string, ms: number, probe: () => T | null | undefined | false): Promise<T> {
  for (const end = Date.now() + ms; Date.now() < end; await sleep(300)) {
    const v = probe();
    if (v) return v;
  }
  throw new Error(`FAILED: timed out waiting for ${what}`);
}

/** Stake SOL whenever the server asks; `useSig` replays an old signature instead of paying. */
function stakeSol(t: Trainer, useSig?: string) {
  t.socket.once('wager:awaiting-deposit', async (p: { roomId: string; escrow: string; lamports: number }) => {
    let sig = useSig;
    if (!sig) {
      const { blockhash } = await conn.getLatestBlockhash('confirmed');
      sig = await send(new Transaction({ feePayer: t.kp.publicKey, recentBlockhash: blockhash }).add(
        SystemProgram.transfer({ fromPubkey: t.kp.publicKey, toPubkey: new PublicKey(p.escrow), lamports: p.lamports }),
      ), t.kp);
      (t as { lastDeposit?: string }).lastDeposit = sig;
    }
    t.socket.emit('wager:deposit', { roomId: p.roomId, signature: sig });
  });
}

async function buyPrint(t: Trainer, name: string): Promise<string> {
  const print = (await searchOffers(name)).filter((o) => o.kind === 'print').sort((a, b) => a.priceLamports - b.priceLamports)[0];
  check(print, `a ${name} print is on offer`);
  const built = await buildOfferBuy('print', print.ref, t.kp.publicKey);
  const sig = await send(built.tx, t.kp);
  const got = await settleOfferBuy({ kind: 'print', ref: print.ref, buyer: t.pubkey, signature: sig, assetId: built.assetId });
  check(await owns(got.assetId, t.kp.publicKey), `${t.label} owns the ${name} print`);
  return got.assetId;
}

const RECORD_PROGRAM = 'Azvhui72c4V35D7SiJihig5VwrdBjDxRxqmUigTuCMdD';
const sha = (b: Buffer | string) => createHash('sha256').update(b).digest();

/** The battle's MagicBlock record came back to devnet with the result, and matches the signed log. */
async function checkBattleRecord(end: { winner: string | null; matchId?: string; record?: string }, players: string[]) {
  check(end.record && end.matchId, 'battle:end names the MagicBlock record');
  const address = new PublicKey(end.record);
  let d: Buffer | undefined;
  for (let i = 0; i < 60 && !d; i++, await sleep(2000)) {
    const acc = await conn.getAccountInfo(address, 'confirmed');
    // back with its own program once the rollup has committed and undelegated it; `finished` is the last byte written
    if (acc?.owner.toBase58() === RECORD_PROGRAM && acc.data[acc.data[236] === 1 ? 269 : 237] === 1) d = acc.data;
  }
  check(d, `the record ${end.record} was committed back to devnet`);
  const key = (at: number) => new PublicKey(d!.subarray(at, at + 32)).toBase58();
  const turns = d.readUInt32LE(136);
  const winner = d[236] === 1 ? key(237) : null;
  const salt = d.subarray(204, 236);
  const { log, hash } = await (await fetch(`${WEB}/api/match/${end.matchId}/verify`)).json() as { log: string; hash: string };
  // the turn hash, recomputed from the log exactly as /docs/battles/battle-record describes
  const lines = log.split('\n');
  const chunk = (from: number, to?: number) => sha(Buffer.concat([salt, Buffer.from(lines.slice(from, to).join('\n'))]));
  let h = Buffer.alloc(32);
  let cut = 0;
  lines.forEach((line, i) => {
    if (line.startsWith('|turn|')) {
      h = sha(Buffer.concat([h, chunk(cut, i + 1)]));
      cut = i + 1;
    }
  });
  h = sha(Buffer.concat([h, chunk(cut)]));
  check(d.subarray(40, 72).equals(sha(end.matchId)), 'the record is for this match');
  check([key(72), key(104)].sort().join() === [...players].sort().join(), 'the record names both players');
  check(winner === end.winner, `the record's winner is the battle's (${winner})`);
  check(turns > 0, `turns were written on the rollup (${turns})`);
  check(d.subarray(172, 204).toString('hex') === hash, 'the record holds the signed log hash');
  check(d.subarray(140, 172).equals(h), 'the record turn hash matches the log');
  const sigs = await conn.getSignaturesForAddress(address, {}, 'confirmed');
  ok(`MagicBlock record: ${turns} turns, winner and log hash committed to devnet`);
  console.log(`    https://explorer.solana.com/address/${address.toBase58()}?cluster=devnet`);
  for (const s of sigs.reverse()) console.log(`    https://explorer.solana.com/tx/${s.signature}?cluster=devnet`);
}

async function main() {
  check(SECRET, 'JWT_SECRET is set');
  const C = trainer('C', wallet('c'));
  const D = trainer('D', wallet('d'));
  console.log('C', C.pubkey, '\nD', D.pubkey, '\nescrow', vault.publicKey.toBase58());
  await Promise.all([C, D].map((t) => until(`${t.label} socket`, 15_000, () => t.socket.connected)));

  step('1. cards and teams');
  await fund(C.kp, 90_000_000);
  await fund(D.kp, 60_000_000);
  // reuse cards left from an earlier run; buy prints only for what's missing
  const playable = async (t: Trainer) => {
    const { cards, profiles } = await t.api<{ cards: { assetId: string }[]; profiles: Record<string, unknown> }>('/api/game/assets?refresh=1');
    return cards.map((c) => c.assetId).filter((id) => profiles[id]);
  };
  const cHas = await playable(C);
  const dHas = await playable(D);
  const c1 = cHas[0] ?? (await buyPrint(C, 'Pikachu'));
  const cStake = cHas[1] ?? (await buyPrint(C, 'Bulbasaur'));
  const d1 = dHas[0] ?? (await buyPrint(D, 'Charmander'));
  for (const [t, team] of [[C, [c1]], [D, [d1]]] as const) {
    const { profiles } = await t.api<{ profiles: Record<string, unknown> }>('/api/game/assets?refresh=1');
    check(team.every((id) => profiles[id]), `${t.label}'s card is playable after sync`);
    await t.api('/api/game/team', { method: 'PUT', body: JSON.stringify({ assetIds: team }) });
  }
  ok(`C has ${c1} + ${cStake}, D has ${d1}; teams saved`);

  step('2. SOL wager: random match, escrow, battle, payout');
  const before = { C: await conn.getBalance(C.kp.publicKey, 'confirmed'), D: await conn.getBalance(D.kp.publicKey, 'confirmed') };
  stakeSol(C);
  stakeSol(D);
  C.socket.emit('queue:joinWager', { wager: { type: 'crypto', amount: STAKE } });
  D.socket.emit('queue:joinWager', { wager: { type: 'crypto', amount: STAKE } });
  const end = await until('the SOL battle to end', 180_000, () => C.ended ?? (C.errors.length && { winner: `error: ${C.errors.join('; ')}` }));
  check(end.winner === C.pubkey || end.winner === D.pubkey, `battle ended with a winner (${end.winner})`);
  const [win, lose] = end.winner === C.pubkey ? [C, D] : [D, C];
  const winBefore = before[win.label as 'C' | 'D'];
  let delta = 0;
  for (let i = 0; i < 45 && delta <= 0; i++, await sleep(2000)) delta = (await conn.getBalance(win.kp.publicKey, 'confirmed')) - winBefore;
  const loseDelta = (await conn.getBalance(lose.kp.publicKey, 'confirmed')) - before[lose.label as 'C' | 'D'];
  // pot 2×STAKE, 2.5% fee → winner nets +0.95×STAKE less one tx fee; loser −STAKE less one tx fee
  check(delta > STAKE * 0.94 && delta <= STAKE * 0.95, `winner net ${delta}`);
  check(loseDelta < -STAKE && loseDelta > -STAKE - 20_000, `loser net ${loseDelta}`);
  ok(`${win.label} won: +${delta / 1e9} SOL; ${lose.label}: ${loseDelta / 1e9} SOL`);
  await checkBattleRecord(end, [C.pubkey, D.pubkey]);
  C.ended = D.ended = null;

  step('3. card wager: C stakes a card against D');
  await C.api('/api/game/assets?refresh=1');
  const ch = await C.api<{ challengeId: string }>('/api/challenge', {
    method: 'POST', body: JSON.stringify({ challengeePubkey: D.pubkey, wager: { type: 'card', assetId: cStake } }),
  });
  C.socket.once('wager:awaiting-deposit', async (p: { roomId: string; cardTx?: string }) => {
    check(p.cardTx, 'the staker got the card deposit transaction');
    const tx = Transaction.from(Buffer.from(p.cardTx, 'base64'));
    const sig = await send(tx, C.kp);
    C.socket.emit('wager:deposit', { roomId: p.roomId, signature: sig });
  });
  for (const t of [C, D]) t.socket.emit('negotiation:accept', { challengeId: ch.challengeId });
  const end2 = await until('the card battle to end', 240_000, () => C.ended ?? ((C.errors.length || D.errors.length) && { winner: `error: ${[...C.errors, ...D.errors].join('; ')}` }));
  check(end2.winner === C.pubkey || end2.winner === D.pubkey, `card battle ended with a winner (${end2.winner})`);
  const cardWinner = end2.winner === C.pubkey ? C : D;
  check(await owns(cStake, cardWinner.kp.publicKey), `the staked card went to the winner (${cardWinner.label})`);
  ok(`${cardWinner.label} won and now holds the staked card ${cStake}`);
  C.ended = D.ended = null;

  step('4. Wonder Trade: forged join refused, then a real swap');
  const vaultCard = await fetch(m.rpcUrl, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'getAssetsByOwner', params: { ownerAddress: vault.publicKey.toBase58(), limit: 1 } }),
  }).then((r) => r.json() as Promise<{ result: { items: { id: string }[] } }>).then((j) => j.result.items[0]!.id);
  const forged = new Promise<string>((res) => C.socket.once('wonder:update', (p: { status: string; message?: string }) => res(`${p.status}: ${p.message ?? ''}`)));
  C.socket.emit('wonder:join', { assetId: vaultCard, signature: (C as { lastDeposit?: string }).lastDeposit ?? 'x' });
  const verdict = await forged;
  check(verdict.startsWith('error'), `a forged Wonder Trade join is refused (got "${verdict}")`);
  ok(`forged join refused: ${verdict}`);
  const mine = async (t: Trainer) => {
    const { cards } = await t.api<{ cards: { assetId: string; ownerPubkey?: string }[] }>('/api/game/assets?refresh=1');
    return cards[0]!.assetId;
  };
  const [cGive, dGive] = [await mine(C), await mine(D)];
  const swapped = Promise.all([C, D].map((t) => new Promise<string>((res, rej) => {
    t.socket.on('wonder:tx', async (p: { assetId: string; txBase64: string }) => {
      const sig = await send(Transaction.from(Buffer.from(p.txBase64, 'base64')), t.kp);
      t.socket.emit('wonder:join', { assetId: p.assetId, signature: sig });
    });
    t.socket.on('wonder:update', (p: { status: string; receivedAssetId?: string; message?: string }) => {
      if (p.status === 'matched') res(p.receivedAssetId!);
      if (p.status === 'error') rej(new Error(`${t.label} wonder error: ${p.message}`));
    });
  })));
  C.socket.emit('wonder:intent', { assetId: cGive });
  await sleep(1000);
  D.socket.emit('wonder:intent', { assetId: dGive });
  const [cGot, dGot] = await swapped;
  check(cGot === dGive && dGot === cGive, 'each got the other card');
  check(await owns(dGive, C.kp.publicKey) && await owns(cGive, D.kp.publicKey), 'owners swapped on-chain');
  ok(`swapped ${cGive} ⇄ ${dGive}`);

  step('5. replay: C reuses its old deposit; the wager is voided and D refunded');
  const old = (C as { lastDeposit?: string }).lastDeposit!;
  // both need a playable team again after the trades
  for (const t of [C, D]) {
    const { cards, profiles } = await t.api<{ cards: { assetId: string }[]; profiles: Record<string, unknown> }>('/api/game/assets?refresh=1');
    await t.api('/api/game/team', { method: 'PUT', body: JSON.stringify({ assetIds: cards.filter((c) => profiles[c.assetId]).map((c) => c.assetId).slice(0, 6) }) });
  }
  const dBefore = await conn.getBalance(D.kp.publicKey, 'confirmed');
  C.updates.length = 0; D.errors.length = 0;
  stakeSol(C, old);
  stakeSol(D);
  C.socket.emit('queue:joinWager', { wager: { type: 'crypto', amount: STAKE } });
  D.socket.emit('queue:joinWager', { wager: { type: 'crypto', amount: STAKE } });
  const refused = await until('the replay to be refused', 60_000, () => C.updates.find((u) => /already used/.test(u)));
  ok(`replay refused: ${refused}`);
  await until('the wager to be voided', 150_000, () => D.errors.find((e) => /cancelled/i.test(e)));
  let back = 0;
  for (let i = 0; i < 20; i++, await sleep(2000)) {
    back = (await conn.getBalance(D.kp.publicKey, 'confirmed')) - dBefore;
    if (back > -20_000) break;
  }
  check(back > -20_000, `D's stake came back (net ${back})`);
  ok(`D refunded (net ${back / 1e9} SOL, just tx fees)`);

  console.log('\nALL GOOD');
}

main().then(
  () => process.exit(0),
  (e) => {
    console.error(e);
    process.exit(1);
  },
);
