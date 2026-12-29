import { randomBytes, randomUUID } from 'node:crypto';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { io, type Socket } from 'socket.io-client';
import bs58 from 'bs58';
import { Connection, Keypair, PublicKey, SystemInstruction, SystemProgram, Transaction } from '@solana/web3.js';
import { normalizeCardName } from '@battler/card-parser';
import { buildTeam, deriveBattleProfile } from '@battler/battle-engine';
import type { CardAttributes, WagerTerms } from '@battler/core';
import { InMemoryCardEscrowStore, InMemoryEscrowStore, buildBubblegumTransferIx, deriveLeafAssetId } from '@battler/settlement';
import { signSession } from '@battler/server-kit';

/*
 * The real server and real connections. Postgres and Solana are stand-ins, so the server's own checks and refunds
 * run on real transactions that never leave this file.
 */
const STAKE = 50_000_000;
const escrow = Keypair.generate();
const card = { id: '', tree: Keypair.generate().publicKey, owner: '', last: '' };
card.id = deriveLeafAssetId(card.tree, 0n).toBase58();
const cardData = () => ({
  assetId: card.id, merkleTree: String(card.tree), leafId: 0, owner: card.owner, proof: [],
  root: String(escrow.publicKey), dataHash: String(escrow.publicKey), creatorHash: String(escrow.publicKey),
});

const db = vi.hoisted(() => {
  process.env.LOG_LEVEL = 'silent';
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return { challenges: new Map<string, any>(), team: [] as unknown[], matchId: '', escrow: null as unknown, cards: null as unknown };
});
vi.mock('@battler/repositories', () => {
  const createChallenge = async (i: { challenger: string; challengee: string; wager: WagerTerms }) => {
    const n = { challengeId: randomUUID(), challengerPubkey: i.challenger, challengeePubkey: i.challengee, wager: i.wager, status: 'PENDING', yes: new Set() };
    db.challenges.set(n.challengeId, n);
    return n;
  };
  const acceptChallenge = async (id: string, who: string) => {
    const n = db.challenges.get(id);
    if (n.yes.add(who).size === 2) n.status = 'ACCEPTED';
    return n;
  };
  return {
    antiCheat: { flagAndMaybeSuspend: async () => {} },
    assets: { getAsset: async () => ({ ownerPubkey: card.owner, playable: true }) },
    challenges: { createChallenge, acceptChallenge, getChallenge: async (id: string) => db.challenges.get(id), listActiveForUser: async () => [], setChallengeStatus: async () => {} },
    matches: { createMatch: async () => (db.matchId = randomUUID()), getMatch: async () => null, saveBattleLog: async () => {}, recordResult: async () => {} },
    teams: { getTeam: async () => ['card'] },
    users: { ensureUser: async () => {}, rateBattle: async () => null },
    wonderTrades: { activeFor: async () => null },
  };
});
vi.mock('@battler/ingest', () => ({
  buildPackedTeam: async () => db.team,
  reverifyTeam: async () => ({ ok: true }),
  getConfiguredProvider: async () => ({}),
  getEffectiveDasSettings: async () => ({ mode: 'devnet', heliusDevnetRpcUrl: 'http://solana.test', activeRpcUrl: 'http://solana.test' }),
}));
vi.mock('../escrowStore.js', () => ({
  PgEscrowStore: class { constructor() { return db.escrow as object; } },
  PgCardEscrowStore: class { constructor() { return db.cards as object; } },
}));
vi.mock('../magicblock.js', () => ({ fundRecorder: async () => {}, recorder: {}, openBattleRecord: () => null }));

/** Everything that was ever sent, by signature, and the SOL the escrow paid out. */
const chain = new Map<string, unknown>();
const payouts: { to: string; lamports: number }[] = [];

function land(tx: Transaction): string {
  const signature = bs58.encode(tx.signature!);
  const message = tx.compileMessage();
  const postBalances = message.accountKeys.map(() => 0);
  for (const ix of tx.instructions) {
    if (ix.programId.equals(SystemProgram.programId)) {
      const { toPubkey, fromPubkey, lamports } = SystemInstruction.decodeTransfer(ix);
      postBalances[message.accountKeys.findIndex((k) => k.equals(toPubkey))]! += Number(lamports);
      if (fromPubkey.equals(escrow.publicKey)) payouts.push({ to: String(toPubkey), lamports: Number(lamports) });
    } else {
      card.owner = String(ix.keys[3]!.pubkey);
      card.last = signature;
    }
  }
  chain.set(signature, { blockTime: Date.now() / 1000, meta: { err: null, preBalances: postBalances.map(() => 0), postBalances }, transaction: { message } });
  return signature;
}
function send(from: Keypair, ix: Parameters<Transaction['add']>[0]): string {
  const tx = new Transaction({ feePayer: from.publicKey, recentBlockhash: bs58.encode(randomBytes(32)) }).add(ix);
  tx.sign(from);
  return land(tx);
}
const pay = (who: Keypair) => send(who, SystemProgram.transfer({ fromPubkey: who.publicKey, toPubkey: escrow.publicKey, lamports: STAKE }));
const giveCard = (from: Keypair, to: PublicKey) => send(from, buildBubblegumTransferIx(cardData(), String(to)));
const paidBack = (who: Keypair) => payouts.filter((p) => p.to === String(who.publicKey)).map((p) => p.lamports);

/** The 120 second windows, ended by hand. */
const windows: (() => void)[] = [];
let http: Awaited<ReturnType<typeof import('../server.js').createServer>>['httpServer'];

beforeAll(async () => {
  Object.assign(process.env, { ESCROW_SECRET_KEY: bs58.encode(escrow.secretKey), TREASURY_WALLET: String(Keypair.generate().publicKey), REDIS_URL: 'redis://127.0.0.1:1' });
  db.escrow = new InMemoryEscrowStore();
  db.cards = Object.assign(new InMemoryCardEscrowStore(), { recordDeposit: async () => {} });
  const { profile } = await deriveBattleProfile('card', normalizeCardName('Snorlax'), { rarity: 'Rare' } as CardAttributes);
  db.team = buildTeam([profile]);

  const { setTimeout: later, setInterval: every } = globalThis;
  vi.stubGlobal('setInterval', (fn: () => void, ms: number) => every(fn, ms === 1_000 ? 40 : ms)); // the matchmaker's tick
  vi.stubGlobal('setTimeout', (fn: () => void, ms: number) => {
    if (ms === 120_000) return windows.push(fn), later(() => {}, 0);
    return later(fn, ms === 5_000 || ms === 2_000 ? 10 : ms); // looking a payment up again
  });
  vi.stubGlobal('fetch', async (_url: string, init: { body: string }) => {
    const { method } = JSON.parse(init.body) as { method: string };
    const d = cardData();
    const result = method === 'getAsset' ? { ownership: { owner: d.owner }, compression: { compressed: true, tree: d.merkleTree, leaf_id: 0, data_hash: d.dataHash, creator_hash: d.creatorHash } }
      : method === 'getAssetProof' ? { root: d.root, proof: [] } : { items: [[card.last, 'Transfer']] };
    return { ok: true, json: async () => ({ result }) };
  });
  const rpc = Connection.prototype;
  vi.spyOn(rpc, 'getTransaction').mockImplementation(async (signature: string) => (chain.get(signature) ?? null) as never);
  vi.spyOn(rpc, 'getLatestBlockhash').mockImplementation(async () => ({ blockhash: bs58.encode(randomBytes(32)), lastValidBlockHeight: 1 }));
  vi.spyOn(rpc, 'sendRawTransaction').mockImplementation(async (raw) => land(Transaction.from(raw as Buffer)));
  vi.spyOn(rpc, 'confirmTransaction').mockImplementation(async () => ({}) as never);

  http = (await (await import('../server.js')).createServer()).httpServer;
  await new Promise<void>((r) => { http.listen(0, r); });
});
const tabs: Socket[] = [];
afterAll(() => { for (const t of tabs) t.disconnect(); http.close(); vi.unstubAllGlobals(); });

const pause = () => new Promise((r) => { setTimeout(r, 200); });

/** A trainer opens the battle page: a connection, and what the server sends it. */
async function open(who: Keypair) {
  const socket = io(`http://localhost:${(http.address() as AddressInfo).port}`, { auth: { token: signSession(String(who.publicKey)) }, transports: ['websocket'], forceNew: true });
  tabs.push(socket);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const heard: [event: string, payload: any][] = [];
  socket.onAny((event, payload) => heard.push([event, payload]));
  await new Promise<void>((r) => { socket.on('connect', r); });
  const got = (event: string) => heard.filter(([e]) => e === event).map(([, p]) => p);
  const asked = () => got('wager:awaiting-deposit');
  const report = (roomId: string, signature: string) => socket.emit('wager:deposit', { roomId, signature });
  const search = () => socket.emit('queue:joinWager', { wager: { type: 'crypto', amount: STAKE } });
  return { socket, got, asked, report, search, says: (event: string, what: unknown) => vi.waitFor(() => expect(got(event).at(-1)).toMatchObject(what as object), 4000) };
}
type Tab = Awaited<ReturnType<typeof open>>;

/** Both look for the same stake: the terms lock and the server asks for it. */
async function locked(a: Tab, b: Tab): Promise<string> {
  const n = a.asked().length;
  a.search(); b.search();
  await vi.waitFor(() => expect([a.asked().length, b.asked().length > 0]).toEqual([n + 1, true]), 4000);
  return a.asked().at(-1).roomId;
}

describe('between the locked terms and the first turn', () => {
  it('asks for the stake again on every new connection, until it is in', async () => {
    const [ash, gary] = [Keypair.generate(), Keypair.generate()];
    const first = await open(ash);
    const roomId = await locked(first, await open(gary));
    first.socket.disconnect();

    const back = await open(ash);
    await back.says('wager:awaiting-deposit', { roomId, lamports: STAKE, escrow: String(escrow.publicKey) });
    const signature = pay(ash);
    back.report(roomId, signature);
    await back.says('wager:deposit-update', { roomId, youDeposited: true, bothDeposited: false, signature });

    const again = await open(ash);
    await again.says('wager:deposit-update', { roomId, youDeposited: true });
    await pause();
    expect(again.asked()).toEqual([]);
  });

  it('counts one stake per player and sends a second payment back, once', async () => {
    const [ash, gary] = [Keypair.generate(), Keypair.generate()];
    const [a, g] = [await open(ash), await open(gary)];
    const roomId = await locked(a, g);
    const matchId = db.matchId;
    const [one, two] = [pay(ash), pay(ash)];
    a.report(roomId, one);
    await a.says('wager:deposit-update', { youDeposited: true, signature: one });
    for (const signature of [two, one, two]) a.report(roomId, signature);
    await a.says('battle:error', { message: expect.stringMatching(/paid this stake twice.*refunded/) });
    a.report(roomId, two);

    g.report(roomId, pay(gary));
    await g.says('negotiation:locked', { roomId });
    windows.at(-1)!(); // too late to cancel
    a.report(roomId, two);
    await pause();
    expect([paidBack(ash), paidBack(gary)]).toEqual([[STAKE], []]);
    expect(await (db.escrow as InMemoryEscrowStore).depositsFor(matchId)).toHaveLength(2);
    a.socket.disconnect(); g.socket.disconnect();
  });

  it('cancels after 120 seconds and sends every stake back once, whenever it is reported', async () => {
    const [ash, gary] = [Keypair.generate(), Keypair.generate()];
    let a = await open(ash);
    const g = await open(gary);
    const roomId = await locked(a, g);
    const [unheard, counted] = [pay(ash), pay(gary)];
    a.socket.disconnect(); // before it could report
    g.report(roomId, counted);
    await g.says('wager:deposit-update', { youDeposited: true });
    windows.at(-1)!();
    await g.says('battle:error', { roomId, message: expect.stringMatching(/cancelled/) });
    expect(paidBack(gary)).toEqual([STAKE]);

    a = await open(ash);
    for (let i = 0; i < 3; i++) { a.report(roomId, unheard); g.report(roomId, counted); }
    await a.says('battle:error', { message: expect.stringMatching(/after the wager was cancelled.*refunded/) });
    a.report(roomId, unheard);
    await pause();
    expect(a.asked()).toEqual([]);
    expect([paidBack(ash), paidBack(gary)]).toEqual([[STAKE], [STAKE]]);

    // a payment that went back is no stake for the next wager
    const next = await locked(a, g);
    a.report(next, unheard);
    await a.says('wager:deposit-update', { roomId: next, youDeposited: false, signature: unheard });
    windows.at(-1)!();
  });

  it('gives a staked card back, but not once it has moved on', async () => {
    const [ash, gary, misty] = [Keypair.generate(), Keypair.generate(), Keypair.generate()];
    const [a, g] = [await open(ash), await open(gary)];
    const stakeCard = async () => {
      const id = randomUUID();
      db.challenges.set(id, { challengeId: id, challengerPubkey: String(ash.publicKey), challengeePubkey: String(gary.publicKey), wager: { type: 'card', assetId: card.id }, status: 'PENDING', yes: new Set() });
      const n = a.asked().length;
      a.socket.emit('negotiation:accept', { challengeId: id }); g.socket.emit('negotiation:accept', { challengeId: id });
      await vi.waitFor(() => expect(a.asked()).toHaveLength(n + 1), 4000);
      return a.asked().at(-1) as { roomId: string; cardTx: string };
    };
    card.owner = String(ash.publicKey);
    const { roomId, cardTx } = await stakeCard();
    expect([!!cardTx, g.asked().at(-1).cardTx]).toEqual([true, undefined]);
    const deposit = giveCard(ash, escrow.publicKey); // sent, but the page is gone before it can say so
    windows.at(-1)!();
    await a.says('battle:error', { roomId, message: expect.stringMatching(/cancelled/) });
    expect(card.owner).toBe(String(ash.publicKey));

    // the next one isn't staked at all: Ash trades the card away, and its new owner sends it to the escrow
    const next = await stakeCard();
    windows.at(-1)!();
    await a.says('battle:error', { roomId: next.roomId });
    giveCard(ash, misty.publicKey);
    giveCard(misty, escrow.publicKey);
    a.report(next.roomId, deposit);
    a.report(roomId, deposit);
    await a.says('wager:deposit-update', { youDeposited: false });
    await pause();
    expect(card.owner).toBe(String(escrow.publicKey));
  });

  it('keeps a search going while a tab shows it, and ends it with the last one', async () => {
    const [ash, gary, misty] = [Keypair.generate(), Keypair.generate(), Keypair.generate()];
    const [one, two] = [await open(ash), await open(ash)];
    one.search();
    await vi.waitFor(() => expect(two.got('queue:waiting')).toHaveLength(1), 4000);
    one.socket.disconnect();
    await pause();
    const g = await open(gary);
    g.search();
    await two.says('wager:awaiting-deposit', { lamports: STAKE });
    windows.at(-1)!();

    two.search();
    await vi.waitFor(() => expect(two.got('queue:waiting')).toHaveLength(2), 4000);
    two.socket.disconnect();
    await pause();
    const m = await open(misty);
    m.search();
    await pause();
    expect(m.asked()).toEqual([]);
  });
});
