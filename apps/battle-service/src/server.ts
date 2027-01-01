import http from 'node:http';
import { Server } from 'socket.io';
import { createAdapter } from '@socket.io/redis-adapter';
import { v4 as uuid } from 'uuid';
import type {
  ClientToServerEvents,
  ServerToClientEvents,
  SocketData,
  WagerTerms,
} from '@battler/core';
import { Connection, PublicKey } from '@solana/web3.js';
import {
  loadServerConfig,
  logger,
  metricsText,
  metricsContentType,
  newRedisConnection,
  pingPostgres,
  pingRedis,
  clusterForNetwork,
} from '@battler/server-kit';
import { assets, challenges, matches as matchRepo, teams, wonderTrades } from '@battler/repositories';
import { buildPackedTeam, reverifyTeam, getEffectiveDasSettings } from '@battler/ingest';
import {
  verifySolTransfer,
  OnChainSettlementService,
  getAssetWithProof,
  buildCnftDepositTx,
  verifyCnftDeposit,
  latestCnftSignature,
  confirmCnftOwner,
  transferCnftFromEscrow,
} from '@battler/settlement';
import { NetworkAwareSettlement, escrowPubkey, loadEscrowKeypair } from './settlement.js';
import { WonderTrade } from './wonder.js';
import { PgEscrowStore, PgCardEscrowStore } from './escrowStore.js';
import { socketAuth } from './auth.js';
import { RoomManager } from './room.js';
import { Matchmaker } from './matchmaker.js';
import { getDasProvider } from './dasProvider.js';
import { fundRecorder, recorder } from './magicblock.js';

const START = Date.now();

/** Hard cap so a fat-fingered or hostile crypto wager can't propose absurd stakes. */
const MAX_WAGER_BASE_UNITS = 1_000_000_000_000_000; // 1M SOL in lamports

/**
 * Server-authoritative wager validation. Never trust client-asserted terms:
 * crypto amounts must be positive integers within a sane cap; card stakes must
 * name an asset (ownership is verified at lock time against the DB).
 */
function validateWagerTerms(w: WagerTerms | null | undefined): string | null {
  if (!w || typeof w !== 'object') return 'missing terms';
  if (w.type === 'none') return 'friendly stakes are disabled — set a SOL or card wager';
  if (w.type === 'crypto') {
    const a = w.amount;
    if (typeof a !== 'number' || !Number.isFinite(a) || !Number.isInteger(a) || a <= 0) {
      return 'amount must be a positive integer';
    }
    if (a > MAX_WAGER_BASE_UNITS) return 'amount too large';
    return null;
  }
  if (w.type === 'card') {
    if (typeof w.assetId !== 'string' || !w.assetId) return 'card stake requires an asset id';
    return null;
  }
  return 'unknown wager type';
}

async function readJson(req: http.IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = [];
  for await (const c of req) chunks.push(c as Buffer);
  if (chunks.length === 0) return null;
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    return null;
  }
}

/**
 * Per-socket fixed-window event throttle. Returns a function that yields false
 * once a socket exceeds `max` events within `windowMs` — cheap flood protection
 * on top of the per-event auth/validation.
 */
function makeSocketThrottle(max = 40, windowMs = 1_000): () => boolean {
  let count = 0;
  let windowStart = Date.now();
  return () => {
    const now = Date.now();
    if (now - windowStart > windowMs) {
      windowStart = now;
      count = 0;
    }
    count += 1;
    return count <= max;
  };
}

/** Recursively collect anything that looks like a cNFT asset id from a payload. */
function collectAssetIds(node: unknown, out = new Set<string>()): Set<string> {
  if (!node || typeof node !== 'object') return out;
  for (const [k, v] of Object.entries(node as Record<string, unknown>)) {
    if ((k === 'assetId' || k === 'asset_id') && typeof v === 'string') out.add(v);
    else if (v && typeof v === 'object') collectAssetIds(v, out);
  }
  return out;
}

export async function createServer() {
  const cfg = loadServerConfig();
  // Network-aware: off-chain credits in mock, real on-chain SOL escrow on devnet/mainnet.
  const settlement = new NetworkAwareSettlement();

  const httpServer = http.createServer((req, res) => {
    void handleHttp(req, res).catch((err) => {
      logger.error({ err }, 'http handler error');
      if (!res.headersSent) res.writeHead(500);
      res.end('error');
    });
  });

  const io = new Server<ClientToServerEvents, ServerToClientEvents, Record<string, never>, SocketData>(
    httpServer,
    {
      // WEB_ORIGIN may be a comma list (proxy front door + raw Railway domain).
      cors: { origin: cfg.webOrigin.split(',').map((o) => o.trim()), credentials: true },
      // Long-polling clients behind the vercel.app edge proxy (ISP-safe front
      // door) lose held-open polls to the proxy's upstream timeout — the
      // session resets and queued packets (negotiation:locked, battle:error)
      // vanish for one player. Cycle polls well under any proxy timeout.
      pingInterval: 10_000,
      pingTimeout: 20_000,
      // Gzipped multi-packet poll responses (>1KB) get mangled crossing the
      // edge proxy and the client silently drops the whole batch — observed as
      // "one player never sees negotiation:locked/battle:error". Payloads are
      // tiny; compression buys nothing here.
      httpCompression: false,
      perMessageDeflate: false,
    },
  );
  const redisConfigured = !!process.env.REDIS_URL?.trim();
  if (redisConfigured && (await pingRedis(3_000))) {
    io.adapter(createAdapter(newRedisConnection(), newRedisConnection()));
  } else {
    logger.warn('[battle-service] Redis unavailable — Socket.IO single-instance mode (set REDIS_URL for scale-out)');
  }
  io.use(socketAuth);

  const rooms = new RoomManager(io, settlement);
  const matchmaker = new Matchmaker(io, rooms);
  const wonder = new WonderTrade(io);
  // Random wager pairs reuse the exact challenge→lock→(escrow)→battle path.
  matchmaker.setWagerStarter(lockAndStart);
  matchmaker.start();
  if (cfg.dasMode !== 'mainnet' && cfg.heliusDevnetRpcUrl) void fundRecorder(cfg.heliusDevnetRpcUrl);

  io.on('connection', (socket) => {
    const pubkey = socket.data.pubkey;
    void socket.join(`user:${pubkey}`);
    logger.info({ pubkey, id: socket.id }, 'socket connected');
    // back in the middle of a battle (a reload, another tab, a return to the page): say which, so the page rejoins it
    const room = rooms.get(rooms.roomIdForPubkey(pubkey) ?? '');
    if (room?.running) {
      const opponent = room.p1Pubkey === pubkey ? room.p2Pubkey : room.p1Pubkey;
      socket.emit('battle:matched', { roomId: room.id, opponent, wager: room.wager });
    } else void emitPendingChallenges(pubkey);
    // terms locked, battle not started: ask for the stake again, or say that it is in
    for (const p of pendingEscrow.values()) if (!p.closed && (p.p1 === pubkey || p.p2 === pubkey)) askForStake(p, pubkey, socket.id);

    // Per-socket flood guard: a hostile client can otherwise spam events (queue
    // churn, negotiation/choice floods). Drop events past ~40/sec for this socket.
    const allow = makeSocketThrottle();
    const guard = <T extends unknown[]>(fn: (...a: T) => void) => (...a: T) => {
      if (!allow()) return;
      fn(...a);
    };

    socket.on('queue:join', guard(() => {
      io.to(`user:${pubkey}`).emit('battle:error', {
        message: 'Free battles are disabled — use wager matchmaking with a SOL or card stake.',
      });
    }));
    socket.on('queue:leave', guard(() => void matchmaker.leave(pubkey)));
    // Random WAGER matchmaking — queue with a stake, get paired with a random equal staker.
    socket.on('queue:joinWager', guard((p) => {
      const err = validateWagerTerms(p.wager);
      if (err) { io.to(`user:${pubkey}`).emit('battle:error', { message: `Invalid wager: ${err}` }); return; }
      // `queue:waiting` goes to every open tab: all of them show this search now
      io.local.in(`user:${pubkey}`).socketsJoin(`searching:${pubkey}`);
      void matchmaker.joinWager(pubkey, p.wager);
    }));
    socket.on('queue:leaveWager', guard(() => void matchmaker.leaveWager(pubkey)));

    // ---- Wonder Trade (random escrow-mediated card swap) ----
    socket.on('wonder:intent', guard((p) => void wonder.intent(pubkey, p.assetId)));
    socket.on('wonder:join', guard((p) => void wonder.join(pubkey, p.assetId, p.signature)));
    socket.on('wonder:leave', guard(() => void wonder.leave(pubkey)));
    void wonder.announce(pubkey);

    socket.on('battle:join', guard((p) => {
      if (!rooms.attach(p.roomId, pubkey, socket)) {
        socket.emit('battle:error', { roomId: p.roomId, message: 'Room not found or not a participant' });
      }
    }));
    socket.on('battle:reconnect', guard((p) => {
      rooms.attach(p.roomId, pubkey, socket);
    }));
    socket.on('battle:choice', guard((p) => void rooms.submitChoice(pubkey, p.roomId, p.choice)));

    // ---- structured negotiation (Phase 9) ----
    socket.on('negotiation:propose', guard((p) => void onPropose(pubkey, p.challengeId, p.wager)));
    socket.on('negotiation:reject', guard((p) => void onReject(pubkey, p.challengeId)));
    socket.on('negotiation:accept', guard((p) => void onAccept(pubkey, p.challengeId)));
    socket.on('wager:deposit', guard((p) => void onWagerDeposit(pubkey, p.roomId, p.signature)));

    socket.on('disconnect', () => {
      rooms.detach(pubkey, socket);
      // The last tab that shows a search takes it along; another tab keeps it.
      if (!io.sockets.adapter.rooms.has(`searching:${pubkey}`)) {
        void matchmaker.leave(pubkey);
        // Also drop them from the WAGER queue — otherwise a player who queues a
        // stake then closes the tab lingers as a ghost, and the next player gets
        // paired with a socket-less pubkey so the battle never locks for one side.
        void matchmaker.leaveWager(pubkey);
      }
      logger.info({ pubkey }, 'socket disconnected');
    });
  });

  async function onPropose(pubkey: string, challengeId: string, wager: WagerTerms) {
    const err = validateWagerTerms(wager);
    if (err) {
      io.to(`user:${pubkey}`).emit('battle:error', { message: `Invalid wager: ${err}` });
      return;
    }
    const n = await challenges.counterChallenge(challengeId, wager, pubkey);
    if (n) emitNegotiation(n);
  }
  async function onReject(pubkey: string, challengeId: string) {
    // Only a participant may reject — prevents griefing arbitrary challenge ids.
    const n = await challenges.rejectChallenge(challengeId, pubkey);
    if (n) emitNegotiation(n);
  }
  async function onAccept(pubkey: string, challengeId: string) {
    const n = await challenges.acceptChallenge(challengeId, pubkey);
    if (!n) return;
    emitNegotiation(n);
    if (n.status === 'ACCEPTED') await lockAndStart(challengeId);
  }

  function emitNegotiation(n: Awaited<ReturnType<typeof challenges.getChallenge>>) {
    if (!n) return;
    const payload = {
      challengeId: n.challengeId,
      challengerPubkey: n.challengerPubkey,
      challengeePubkey: n.challengeePubkey,
      status: n.status,
      wager: n.wager,
      challengerAccepted: n.challengerAccepted,
      challengeeAccepted: n.challengeeAccepted,
    };
    for (const who of [n.challengerPubkey, n.challengeePubkey]) {
      io.to(`user:${who}`).emit('negotiation:update', payload);
    }
  }

  async function emitPendingChallenges(pubkey: string) {
    const list = await challenges.listActiveForUser(pubkey);
    for (const n of list) emitNegotiation(n);
  }

  // Rooms held in the "awaiting escrow deposits" phase (on-chain SOL wagers).
  interface PendingEscrow {
    challengeId: string;
    matchId: string;
    roomId: string;
    p1: string;
    p2: string;
    lamports: number;
    /**
     * Card wager: only the card's owner deposits, and the deposit is the card itself. `tx` is that deposit, unsigned.
     * `done`: given back, or staked again in a newer wager, so this wager must not move the card any more.
     */
    card?: { assetId: string; staker: string; tx: string; done?: boolean };
    wager: WagerTerms;
    cluster: string;
    rpcUrl: string;
    deposited: Set<string>;
    timer: NodeJS.Timeout;
    opened: number;
    /** The battle started or the wager was cancelled: a stake that is reported from now on goes back. */
    closed?: boolean;
    /** Counting a stake, cancelling and starting wait for each other here. */
    turn: Promise<unknown>;
  }
  const pendingEscrow = new Map<string, PendingEscrow>();
  /** `${roomId}:${pubkey}:${signature}` deposit reports currently being verified (dedupe while polling). */
  const depositsInFlight = new Set<string>();
  const reportsInFlight = (roomId: string, pubkey: string) =>
    [...depositsInFlight].filter((k) => k.startsWith(`${roomId}:${pubkey}:`)).length;

  function inTurn(p: PendingEscrow, step: () => Promise<void>): Promise<void> {
    const mine = p.turn.then(step, step);
    p.turn = mine;
    return mine;
  }

  /** Ask for a stake, or say that it is in: when the terms lock, and on every new connection until the battle starts. */
  function askForStake(p: PendingEscrow, who: string, to = `user:${who}`) {
    const { roomId, lamports, cluster, card } = p;
    if (p.deposited.has(who)) {
      io.to(to).emit('wager:deposit-update', { roomId, youDeposited: true, bothDeposited: false });
    } else if (!reportsInFlight(roomId, who)) { // not while a payment of theirs is being looked up
      io.to(to).emit('wager:awaiting-deposit', {
        roomId, escrow: escrowPubkey!, lamports, cluster,
        ...(card ? { assetId: card.assetId, ...(who === card.staker ? { cardTx: card.tx } : {}) } : {}),
      });
    }
  }

  function emitStart(challengeId: string, roomId: string, wager: WagerTerms) {
    const startsAt = Date.now() + 3_000;
    const room = rooms.get(roomId);
    for (const [who, opponent] of [[room?.p1Pubkey, room?.p2Pubkey], [room?.p2Pubkey, room?.p1Pubkey]]) {
      if (who) io.to(`user:${who}`).emit('negotiation:locked', { challengeId, roomId, wager, startsAt, opponent });
    }
  }

  async function lockAndStart(challengeId: string) {
    const n = await challenges.getChallenge(challengeId);
    if (!n || n.status !== 'ACCEPTED') return;

    // Every failure past this point MUST notify both players and clear the
    // challenge — a silent return leaves both clients stuck on "waiting…"
    // forever after they already accepted (prod bug, June 2026).
    const abort = async (message: string) => {
      for (const who of [n.challengerPubkey, n.challengeePubkey]) {
        io.to(`user:${who}`).emit('battle:error', { message });
      }
      await challenges.setChallengeStatus(challengeId, 'REJECTED').catch(() => {});
    };

    try {
      await lockAndStartInner(n, challengeId, abort);
    } catch (e) {
      logger.error({ err: e, challengeId }, 'lockAndStart failed');
      await abort(`Battle failed to start: ${e instanceof Error ? e.message : 'server error'} — stakes were NOT collected.`);
    }
  }

  async function lockAndStartInner(
    n: NonNullable<Awaited<ReturnType<typeof challenges.getChallenge>>>,
    challengeId: string,
    abort: (message: string) => Promise<void>,
  ) {
    // Re-validate terms server-side at the moment of commitment (defense in depth).
    const wErr = validateWagerTerms(n.wager);
    if (wErr) {
      await abort(`Wager rejected: ${wErr}`);
      return;
    }

    const provider = await getDasProvider();

    const aAssets = await teams.getTeam(n.challengerPubkey);
    const bAssets = await teams.getTeam(n.challengeePubkey);
    const va = await reverifyTeam(provider, aAssets, n.challengerPubkey);
    const vb = await reverifyTeam(provider, bAssets, n.challengeePubkey);
    if (!va.ok || !vb.ok) {
      await abort(
        `Card ownership re-check failed for ${!va.ok ? 'the challenger' : 'the opponent'} — re-sync the collection and save the team again on the current network.`,
      );
      return;
    }

    // Cards from "Add card" are free and exist only in our DB; they can't fight for real stakes.
    if ([...aAssets, ...bAssets].some((id) => id.startsWith('custom_') || id.startsWith('devnet_'))) {
      await abort('A team includes a card added with “Add card”. Wager battles need cards held on-chain — swap it out on the Team page.');
      return;
    }

    // A staked card must actually be owned by a participant and be playable —
    // otherwise a loss would (mock) reassign or (on-chain) try to move a card the
    // staker doesn't hold. Verify against the freshly re-verified DB state.
    let staker: string | null = null;
    if (n.wager.type === 'card' && n.wager.assetId) {
      const rec = await assets.getAsset(n.wager.assetId);
      const owner = rec?.ownerPubkey;
      if (!rec || !rec.playable || (owner !== n.challengerPubkey && owner !== n.challengeePubkey)) {
        await abort('Staked card is not owned by a player or is not playable');
        return;
      }
      staker = owner;
    }
    const aTeam = await buildPackedTeam(aAssets);
    const bTeam = await buildPackedTeam(bAssets);
    if (!aTeam.length || !bTeam.length) {
      // Tell each player which side is missing — was a silent `return` that left
      // both clients stuck on "waiting…" after accepting.
      const msgFor = (mineEmpty: boolean) =>
        mineEmpty
          ? 'You have no playable saved team — build and save a team on the Team page, then challenge again.'
          : 'Your opponent has no playable saved team yet — ask them to save a team first.';
      io.to(`user:${n.challengerPubkey}`).emit('battle:error', { message: msgFor(!aTeam.length) });
      io.to(`user:${n.challengeePubkey}`).emit('battle:error', { message: msgFor(!bTeam.length) });
      await challenges.setChallengeStatus(challengeId, 'REJECTED').catch(() => {});
      return;
    }

    const matchId = await matchRepo.createMatch({
      p1: n.challengerPubkey,
      p2: n.challengeePubkey,
      p1TeamAssets: aAssets,
      p2TeamAssets: bAssets,
      wager: n.wager,
    });
    const roomId = uuid();

    // Decide whether this match needs an on-chain escrow deposit phase first.
    const eff = await getEffectiveDasSettings().catch(() => null);
    if (!eff) {
      // Settings live in Redis; if unreadable we cannot know mock vs on-chain.
      // Never guess on a money path — abort loudly instead of a free battle.
      await abort('Battle server cannot read network settings (Redis unavailable) — try again in a minute.');
      logger.error({ challengeId }, 'lockAndStart: settings unreadable');
      return;
    }
    const cluster = clusterForNetwork(eff.mode);
    const rpcUrl = (cluster === 'mainnet-beta' ? eff.heliusRpcUrl : eff.heliusDevnetRpcUrl) ?? '';
    // Any positive crypto wager REQUIRES the on-chain escrow phase — previously
    // this keyed off "is an RPC configured", so a config gap silently started a
    // real-SOL match with no money moving.
    const wantsOnChainCrypto = n.wager.type === 'crypto' && (n.wager.amount ?? 0) > 0;
    if (wantsOnChainCrypto && (!escrowPubkey || !rpcUrl)) {
      await abort(
        'On-chain SOL escrow is not configured on the battle server — SOL wagers are unavailable until escrow is enabled.',
      );
      logger.error({ challengeId, escrowConfigured: !!escrowPubkey, rpcUrl: !!rpcUrl }, 'crypto wager blocked — no escrow');
      return;
    }

    // A staked card goes into escrow before the battle too, or the loser would simply keep it.
    let cardTx: string | undefined;
    if (staker && n.wager.assetId) {
      if (!escrowPubkey || !rpcUrl) {
        await abort('Card escrow is not configured on the battle server — card wagers are unavailable.');
        return;
      }
      const data = await getAssetWithProof(rpcUrl, n.wager.assetId);
      if (data.owner !== staker) {
        await abort('The staked card is no longer in its owner’s wallet — re-sync your collection and challenge again.');
        return;
      }
      const { blockhash } = await new Connection(rpcUrl, 'confirmed').getLatestBlockhash('confirmed');
      cardTx = buildCnftDepositTx(data, escrowPubkey, blockhash, { feePayer: staker })
        .serialize({ requireAllSignatures: false, verifySignatures: false })
        .toString('base64');
    }

    const onChainWager = (wantsOnChainCrypto || !!cardTx) && !!escrowPubkey && !!rpcUrl;

    await rooms.create(
      {
        id: roomId,
        matchId,
        p1Pubkey: n.challengerPubkey,
        p2Pubkey: n.challengeePubkey,
        p1Team: aTeam,
        p2Team: bTeam,
        wager: n.wager,
        ...(cluster === 'devnet' && rpcUrl ? { recordRpc: rpcUrl } : {}),
      },
      !onChainWager, // autoStart unless we must collect deposits first
    );

    if (onChainWager) {
      const lamports = cardTx ? 0 : n.wager.amount!;
      const card = cardTx && staker ? { assetId: n.wager.assetId!, staker, tx: cardTx } : undefined;
      // its owner had the card just now, so an older wager for it has nothing left to give back
      if (card) for (const older of pendingEscrow.values()) if (older.card?.assetId === card.assetId) older.card.done = true;
      const p: PendingEscrow = {
        challengeId, matchId, roomId,
        p1: n.challengerPubkey, p2: n.challengeePubkey,
        lamports, card, wager: n.wager, cluster, rpcUrl, deposited: new Set(),
        timer: setTimeout(() => void inTurn(p, () => voidEscrow(roomId, 'deposit timeout')), 120_000),
        opened: Date.now(), turn: Promise.resolve(),
      };
      pendingEscrow.set(roomId, p);
      // kept for a day, also when it is over: a player who paid and lost the page may only come back later
      // ponytail: in memory, so a restart forgets it; store open wagers in Postgres if that starts to matter
      setTimeout(() => pendingEscrow.delete(roomId), 86_400_000).unref();
      for (const who of [n.challengerPubkey, n.challengeePubkey]) askForStake(p, who);
      logger.info({ challengeId, roomId, matchId, lamports, cluster }, 'on-chain wager → awaiting escrow deposits');
      return;
    }

    emitStart(challengeId, roomId, n.wager);
    logger.info({ challengeId, roomId, matchId }, 'negotiation locked → battle starting');
  }

  /** A player submitted a stake-deposit signature; verify + record; start when both in.
   *  The player has already PAID at this point — any throw must surface, never vanish. */
  async function onWagerDeposit(pubkey: string, roomId: string, signature: string) {
    try {
      await onWagerDepositInner(pubkey, roomId, signature);
    } catch (e) {
      logger.error({ err: e, roomId, pubkey }, 'wager deposit handling failed');
      io.to(`user:${pubkey}`).emit('wager:deposit-update', {
        roomId,
        youDeposited: false,
        bothDeposited: false,
        message: `Server error while verifying your stake — it will be refunded if the battle does not start. (${e instanceof Error ? e.message : 'error'})`,
      });
    }
  }

  async function onWagerDepositInner(pubkey: string, roomId: string, signature: string) {
    const p = pendingEscrow.get(roomId);
    if (!p || (pubkey !== p.p1 && pubkey !== p.p2)) return;
    const flightKey = `${roomId}:${pubkey}:${signature}`;
    // duplicate report while we poll, or more payments at once than a player can have made
    if (depositsInFlight.has(flightKey) || reportsInFlight(roomId, pubkey) >= 3) return;
    depositsInFlight.add(flightKey);
    try {
      await verifyAndRecordDeposit(p, pubkey, roomId, signature);
    } finally {
      depositsInFlight.delete(flightKey);
    }
  }

  /**
   * Say where a stake stands. `signature` is set when this is the last word on that payment (counted, sent back or
   * refused); until then the page keeps reporting it on every new connection.
   */
  function answer(p: PendingEscrow, pubkey: string, signature?: string, message?: string) {
    const youDeposited = !p.closed && p.deposited.has(pubkey);
    io.to(`user:${pubkey}`).emit('wager:deposit-update', {
      roomId: p.roomId, youDeposited, bothDeposited: false, signature,
      message: youDeposited || p.closed ? undefined : message,
    });
  }

  async function verifyAndRecordDeposit(p: PendingEscrow, pubkey: string, roomId: string, signature: string) {
    if (p.card) return verifyAndRecordCardDeposit(p, pubkey, roomId, signature);
    const conn = new Connection(p.rpcUrl, 'confirmed');
    const opts = { signature, from: pubkey, to: escrowPubkey!, minLamports: p.lamports, maxAgeSec: maxAge(p) };
    // Clients report the signature as soon as the wallet sends it, and our RPC can
    // lag theirs — poll ~60s before calling a paid stake missing (it was rejected
    // on the first miss, stranding SOL that landed a moment later).
    let v = await verifySolTransfer(conn, opts);
    for (let i = 0; i < 12 && !v.ok && v.pending; i++) {
      await new Promise((r) => setTimeout(r, 5_000));
      v = await verifySolTransfer(conn, opts);
    }
    if (!v.ok) {
      answer(p, pubkey, v.pending ? undefined : signature, v.reason);
      return;
    }
    const store = new PgEscrowStore(p.cluster);
    let extra = false;
    await inTurn(p, async () => {
      // One stake per seat, while the wager is open. Any other payment is recorded apart from the pot and goes back.
      const stake = !p.closed && !p.deposited.has(pubkey);
      const fresh = await store.recordDeposit({ matchId: stake ? p.matchId : `extra:${signature}`, pubkey, signature, lamports: v.lamports });
      // A signature already recorded counts only for this same match and player; otherwise one real
      // deposit could be replayed to "stake" in every later match for free.
      if (stake && (fresh || (await store.depositsFor(p.matchId)).some((d) => d.pubkey === pubkey))) {
        await markDeposited(p, pubkey, roomId, signature);
        return;
      }
      extra = fresh;
      answer(p, pubkey, signature, 'That transaction was already used for another stake.');
    });
    if (extra) await refundLateDeposit(p, pubkey, v.lamports, signature);
  }

  /** How old a deposit may be, in seconds: made for this wager, give or take a clock that is off. */
  const maxAge = (p: PendingEscrow) => 900 + (Date.now() - p.opened) / 1000;

  async function markDeposited(p: PendingEscrow, pubkey: string, roomId: string, signature: string) {
    p.deposited.add(pubkey);
    const both = p.card ? true : p.deposited.has(p.p1) && p.deposited.has(p.p2);
    io.to(`user:${pubkey}`).emit('wager:deposit-update', { roomId, youDeposited: true, bothDeposited: both, signature });
    if (both) {
      clearTimeout(p.timer);
      p.closed = true;
      await rooms.start(roomId);
      emitStart(p.challengeId, roomId, p.wager);
      logger.info({ roomId, matchId: p.matchId }, 'stakes in escrow → on-chain wager battle starting');
    }
  }

  /** Card wager: the staker moved the card into escrow; verify it was this card, from them, then start. */
  async function verifyAndRecordCardDeposit(p: PendingEscrow, pubkey: string, roomId: string, signature: string) {
    const card = p.card!;
    if (pubkey !== card.staker) return;
    // counted or given back: whatever the escrow holds this card for now, it isn't this wager
    const dealtWith = () => card.done || p.deposited.has(pubkey);
    if (dealtWith()) {
      answer(p, pubkey, signature);
      return;
    }
    const conn = new Connection(p.rpcUrl, 'confirmed');
    const want = { signature, assetId: card.assetId, from: pubkey, to: escrowPubkey!, maxAgeSec: maxAge(p) };
    let v = await verifyCnftDeposit(conn, want);
    for (let i = 0; i < 12 && !v.ok && v.pending; i++) {
      await new Promise((r) => setTimeout(r, 5_000));
      v = await verifyCnftDeposit(conn, want);
    }
    // DAS (which settlement reads) lags the chain by a few seconds.
    let held = v.ok && (await confirmCnftOwner(p.rpcUrl, card.assetId, escrowPubkey!));
    for (let i = 0; v.ok && !held && i < 10; i++) {
      await new Promise((r) => setTimeout(r, 2_000));
      held = await confirmCnftOwner(p.rpcUrl, card.assetId, escrowPubkey!);
    }
    if (!v.ok || !held) {
      const final = dealtWith() || (!v.ok && !v.pending);
      answer(p, pubkey, final ? signature : undefined, v.ok ? 'Your card is not visible in escrow yet.' : v.reason);
      return;
    }
    await inTurn(p, async () => {
      if (!p.closed && !dealtWith()) {
        await new PgCardEscrowStore(p.cluster).recordDeposit({ matchId: p.matchId, assetId: card.assetId, staker: pubkey, depositSig: signature });
        await markDeposited(p, pubkey, roomId, signature);
        return;
      }
      if (!dealtWith()) await returnStakedCard(p, 'late');
      answer(p, pubkey, dealtWith() ? signature : undefined);
    });
  }

  /** Give a staked card back to its owner (cancelled or late); the player is told either way. */
  async function returnStakedCard(p: PendingEscrow, why: 'late' | 'void') {
    const card = p.card!;
    const kp = loadEscrowKeypair();
    try {
      if (!kp) throw new Error('escrow not configured');
      const to = kp.publicKey.toBase58();
      const connection = new Connection(p.rpcUrl, 'confirmed');
      if (!(await confirmCnftOwner(p.rpcUrl, card.assetId, to))) return; // never deposited
      // The escrow holds cards for others too. This one goes back only if its owner sending it in is the last thing
      // that happened to it, and if that was not for the Wonder Trade.
      const signature = await latestCnftSignature(p.rpcUrl, card.assetId);
      const sent = await verifyCnftDeposit(connection, { signature, assetId: card.assetId, from: card.staker, to, maxAgeSec: maxAge(p) });
      if (!sent.ok && sent.pending) throw new Error(sent.reason);
      const trade = await wonderTrades.activeFor(card.staker);
      if (card.done || !sent.ok || (trade?.status === 'queued' && trade.assetId === card.assetId)) {
        logger.warn({ roomId: p.roomId, assetId: card.assetId, signature, sent }, 'the escrow holds this card for something else, not returned');
        return;
      }
      card.done = true;
      const sig = await transferCnftFromEscrow({ connection, escrow: kp, rpcUrl: p.rpcUrl }, card.assetId, card.staker);
      await new PgCardEscrowStore(p.cluster).recordCardOutcome({ matchId: p.matchId, assetId: card.assetId, to: card.staker, signature: sig, voided: true }).catch(() => {});
      logger.warn({ roomId: p.roomId, assetId: card.assetId, sig, why }, 'staked card returned');
      if (why === 'late') io.to(`user:${card.staker}`).emit('battle:error', { message: 'Your card landed after the wager was cancelled — it has been returned.' });
    } catch (e) {
      logger.error({ err: e, roomId: p.roomId, assetId: card.assetId }, 'STAKED CARD NOT RETURNED — manual return needed');
      io.to(`user:${card.staker}`).emit('battle:error', { message: `Returning your staked card failed — contact support (card ${card.assetId}).` });
    }
  }

  /** Send the SOL recorded under `id` (a match, or one extra payment) back to whoever paid it. Once per id. */
  async function sendBack(p: PendingEscrow, id: string) {
    const kp = loadEscrowKeypair();
    const cfg = loadServerConfig();
    if (!kp || !cfg.treasuryWallet) throw new Error('escrow not configured');
    await new OnChainSettlementService(
      { connection: new Connection(p.rpcUrl, 'confirmed'), escrow: kp, treasury: new PublicKey(cfg.treasuryWallet), feeBps: cfg.platformFeeBps },
      new PgEscrowStore(p.cluster),
    ).refund(id);
  }

  /** A payment that isn't the stake, already recorded as such: it was late, or the seat had been paid. */
  async function refundLateDeposit(p: PendingEscrow, pubkey: string, lamports: number, signature: string) {
    const twice = p.deposited.has(pubkey);
    try {
      await sendBack(p, `extra:${signature}`);
      logger.warn({ roomId: p.roomId, pubkey, lamports, signature, twice }, 'late or second wager deposit refunded');
      io.to(`user:${pubkey}`).emit('battle:error', { message: twice ? 'You paid this stake twice. The second payment has been refunded.' : 'Your stake landed after the wager was cancelled — it has been refunded.' });
    } catch (e) {
      logger.error({ err: e, roomId: p.roomId, pubkey, lamports, signature }, 'LATE DEPOSIT NOT REFUNDED — manual refund needed');
      io.to(`user:${pubkey}`).emit('battle:error', { message: `${twice ? 'You paid this stake twice' : 'Your stake landed after the wager was cancelled'} and the automatic refund failed — contact support with tx ${signature}.` });
    }
  }

  /** No-show / timeout: refund whoever deposited and discard the room. */
  async function voidEscrow(roomId: string, reason: string) {
    const p = pendingEscrow.get(roomId);
    if (!p || p.closed) return;
    p.closed = true;
    clearTimeout(p.timer);
    rooms.discard(roomId);
    if (p.card) await returnStakedCard(p, 'void');
    else await sendBack(p, p.matchId).catch((e) => logger.error({ err: e, roomId }, 'escrow refund failed'));
    for (const who of [p.p1, p.p2]) {
      io.to(`user:${who}`).emit('battle:error', { roomId, message: `Wager cancelled (${reason}). Any deposit was refunded.` });
    }
  }

  async function handleHttp(req: http.IncomingMessage, res: http.ServerResponse) {
    const url = new URL(req.url ?? '/', 'http://localhost');

    if (req.method === 'GET' && url.pathname === '/health') {
      const [redis, postgres] = await Promise.all([pingRedis(), pingPostgres()]);
      const redisOptional = !process.env.REDIS_URL?.trim();
      const healthy = postgres && (redis || redisOptional);
      const body = {
        status: healthy ? 'ok' : 'degraded',
        uptime: Math.floor((Date.now() - START) / 1000),
        redis: redis ? 'ok' : 'err',
        postgres: postgres ? 'ok' : 'err',
        escrow: escrowPubkey ? 'ok' : 'missing',
        recorder,
      };
      res.writeHead(healthy ? 200 : 503, { 'content-type': 'application/json' });
      res.end(JSON.stringify(body));
      return;
    }

    if (req.method === 'GET' && url.pathname === '/metrics') {
      res.writeHead(200, { 'content-type': metricsContentType });
      res.end(await metricsText());
      return;
    }

    // Phase 10 — Helius webhook: a cNFT transfer means re-verify those assets.
    if (req.method === 'POST' && url.pathname === '/webhooks/helius') {
      // When a secret is configured, require it (Authorization header) so a
      // stranger can't spam reverify-flags / abuse the endpoint as a DoS vector.
      const secret = cfg.heliusWebhookSecret;
      if (secret) {
        const provided = req.headers.authorization ?? '';
        const bearer = provided.startsWith('Bearer ') ? provided.slice(7) : provided;
        if (bearer !== secret) {
          res.writeHead(401, { 'content-type': 'application/json' });
          res.end(JSON.stringify({ error: 'unauthorized' }));
          return;
        }
      }
      const body = await readJson(req);
      const ids = collectAssetIds(body);
      for (const id of ids) await assets.flagForReverify(id).catch(() => undefined);
      logger.info({ count: ids.size }, 'helius webhook: flagged assets for reverify');
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ flagged: ids.size }));
      return;
    }

    res.writeHead(404);
    res.end('not found');
  }

  return { httpServer, io, matchmaker };
}
