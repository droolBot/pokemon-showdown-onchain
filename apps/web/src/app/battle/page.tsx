'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { io, type Socket } from 'socket.io-client';
import { useConnection, useWallet } from '@solana/wallet-adapter-react';
import { PublicKey, SendTransactionError, SystemProgram, Transaction } from '@solana/web3.js';
import bs58 from 'bs58';
import type { ClientToServerEvents, ServerToClientEvents, Negotiation, WagerTerms } from '@battler/core';
import { apiClient, getToken } from '@/lib/api';
import { useAppData } from '@/components/AppDataProvider';
import { useSession } from '@/components/Providers';
import { useBattlePlayer } from '@/lib/useBattlePlayer';
import { BattleLobby } from '@/components/battle/BattleLobby';
import { VsOverlay, trainerSprite } from '@/components/battle/VsOverlay';
import { BattleScreen, placeOf } from '@/components/battle/BattleScreen';
import { formatCryptoWager, short } from '@/components/battle/shared';
import { PageShell, SignInGate } from '@/components/ui';

type BattleSocket = Socket<ServerToClientEvents, ClientToServerEvents>;
/* eslint-disable @typescript-eslint/no-explicit-any */ // sim request is dynamic JSON

interface NegoView { status: string; wager: WagerTerms; challengerAccepted: boolean; challengeeAccepted: boolean }

// A signed stake stays in this browser until the server has said what became of it. A page that is loaded again in
// the middle of paying, or another tab, reports that payment instead of asking the wallet for a second one.
// Without `raw` it is a stake that counted.
const stakeKey = (pubkey: string, roomId: string) => `battler_stake:${pubkey}:${roomId}`;
const savedStake = (key: string): { signature: string; raw?: string } | null => JSON.parse(localStorage.getItem(key) ?? 'null');

export default function BattlePage() {
  const { signedIn, pubkey } = useSession();
  const { connection } = useConnection();
  const wallet = useWallet();
  // Keep wallet/connection in refs so the persistent socket handlers (bound once
  // on sign-in) always see the live values without stale closures.
  const walletRef = useRef(wallet);
  walletRef.current = wallet;
  const connRef = useRef(connection);
  connRef.current = connection;

  // ---- battle playback ----
  // messages name the other trainer the way the games do: BLUE sent out MEWTWO!
  const foeLabel = useRef<string | null>(null);
  const { feed, side, reset, ...playback } = useBattlePlayer((text, f, me) =>
    foeLabel.current ? text.replace(short(f.names[me === 'p1' ? 'p2' : 'p1']), foeLabel.current.toUpperCase()) : text);
  const { field, myId, log: logLines } = playback;
  const [request, setRequest] = useState<any | null>(null);

  const [status, setStatus] = useState('Ready');
  const [roomId, setRoomId] = useState<string | null>(null);
  const [playing, setPlaying] = useState(false);
  const [searching, setSearching] = useState(false);
  const [deadline, setDeadline] = useState<number | null>(null);
  const [now, setNow] = useState(Date.now());
  const [ended, setEnded] = useState<{ roomId: string; winner: string | null; reason: string; record?: string } | null>(null);
  const [oppName, setOppName] = useState<string | null>(null);

  // ---- lobby / wager ----
  const { assets } = useAppData();
  const [oppKey, setOppKey] = useState('');
  const [oppDisplayName, setOppDisplayName] = useState<string | null>(null);
  const [wmode, setWmode] = useState<'random' | 'specific' | 'wonder'>('random');
  const [wkind, setWkind] = useState<'crypto' | 'card'>('crypto');
  const [wamount, setWamount] = useState(0.05);
  const [wcard, setWcard] = useState<string | null>(null);
  const [challengeId, setChallengeId] = useState<string | null>(null);
  const [nego, setNego] = useState<NegoView | null>(null);
  const [activeWager, setActiveWager] = useState<WagerTerms>({ type: 'crypto', amount: 50_000_000 });
  const [busy, setBusy] = useState(false);
  const [battleWsUrl, setBattleWsUrl] = useState<string | null>(null);

  // True only after the client has mounted (see the signed-out gate below).
  const [hydrated, setHydrated] = useState(false);
  useEffect(() => setHydrated(true), []);

  // Full-screen VS clash splash shown for a few seconds when a match locks.
  const [vsLocked, setVsLocked] = useState(false);
  const vsTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const flashVs = useCallback(() => {
    setVsLocked(true);
    if (vsTimer.current) clearTimeout(vsTimer.current);
    vsTimer.current = setTimeout(() => setVsLocked(false), 3200);
  }, []);
  useEffect(() => () => { if (vsTimer.current) clearTimeout(vsTimer.current); }, []);

  // ---- Wonder Trade ----
  const [wonderCard, setWonderCard] = useState<string | null>(null);
  const [wonderBusy, setWonderBusy] = useState(false);
  const [wonderState, setWonderState] = useState<{
    status: 'queued' | 'matched' | 'refunded' | 'error';
    message?: string;
    receivedAssetId?: string;
  } | null>(null);

  // Trainer identities for the VS face-off panel (me + whoever I'm facing).
  const [me, setMe] = useState<{ pubkey: string; username: string | null; rating: number } | null>(null);
  const [oppUser, setOppUser] = useState<{ pubkey: string; username: string | null; rating: number } | null>(null);
  useEffect(() => {
    if (!signedIn) { setMe(null); return; }
    apiClient.getProfile().then(setMe).catch(() => {});
  }, [signedIn]);
  useEffect(() => {
    if (!oppKey) { setOppUser(null); return; }
    let alive = true;
    apiClient.getUser(oppKey).then((u) => { if (alive) setOppUser(u); }).catch(() => {});
    return () => { alive = false; };
  }, [oppKey]);

  foeLabel.current = oppUser?.username ?? oppDisplayName;

  // Resolve battle-service URL at runtime (server env BATTLE_WS_PUBLIC_URL — no rebuild needed).
  useEffect(() => {
    if (!signedIn) {
      setBattleWsUrl(null);
      return;
    }
    let alive = true;
    fetch('/api/config')
      .then((r) => r.json() as Promise<{ wsUrl?: string | null }>)
      .then((cfg) => {
        if (!alive) return;
        const url = cfg.wsUrl?.trim() || null;
        setBattleWsUrl(url);
        if (!url) {
          setStatus(
            'The battle server is offline. Try again in a minute.',
          );
        }
      })
      .catch(() => {
        if (alive) setBattleWsUrl(null);
      });
    return () => {
      alive = false;
    };
  }, [signedIn]);

  // Preselect an opponent passed from the Friends tab (/battle?opp=<addr>&name=<username>).
  useEffect(() => {
    const sp = new URLSearchParams(window.location.search);
    const opp = sp.get('opp');
    if (opp && opp.trim().length >= 32) {
      setOppKey(opp.trim());
      setOppDisplayName(sp.get('name'));
      setWmode('specific');
    }
  }, []);

  const socketRef = useRef<BattleSocket | null>(null);
  const challengeIdRef = useRef<string | null>(null);
  challengeIdRef.current = challengeId;
  const battleRef = useRef<string | null>(null); // the room of the battle on screen
  battleRef.current = playing ? roomId : null;
  const iAmChallenger = useRef(false);

  const refreshBalance = useCallback(() => {
    window.dispatchEvent(new Event('balance-refresh'));
  }, []);

  const applyNegotiation = useCallback((n: Negotiation, myPubkey: string) => {
    iAmChallenger.current = n.challengerPubkey === myPubkey;
    setChallengeId(n.challengeId);
    setNego({
      status: n.status,
      wager: n.wager,
      challengerAccepted: n.challengerAccepted,
      challengeeAccepted: n.challengeeAccepted,
    });
    if (n.challengeePubkey === myPubkey) setOppKey(n.challengerPubkey);
    if (n.wager.type === 'crypto') {
      setWkind('crypto');
      setWamount((n.wager.amount ?? 0) / 1_000_000_000);
    } else if (n.wager.type === 'card' && n.wager.assetId) {
      setWkind('card');
      setWcard(n.wager.assetId);
    }
  }, []);

  const pollPendingChallenges = useCallback(async (myPubkey: string) => {
    try {
      const { challenges: list } = await apiClient.pendingChallenges();
      const active = list[0];
      if (!active || battleRef.current) return;
      const isNew = challengeIdRef.current !== active.challengeId;
      applyNegotiation(active, myPubkey);
      if (isNew) {
        setStatus(iAmChallenger.current ? 'Challenge sent. Waiting for the opponent…' : 'Incoming challenge. Review terms below');
      }
    } catch {
      /* battle page works without poll */
    }
  }, [applyNegotiation]);

  const resetBattleState = useCallback(() => {
    reset();
    setRequest(null); setEnded(null);
  }, [reset]);

  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 500); return () => clearInterval(t); }, []);
  useEffect(() => { setWamount(0.05); }, []);

  /** The wagers this page still has to pay for, as the server last said. */
  const [unpaid] = useState(() => new Set<string>());

  /** Sign a stake, keep it, send it and report it. Null: by the time the wallet answered, it was no longer wanted. */
  const sendStake = useCallback(async (rid: string, tx: Transaction) => {
    const w = walletRef.current;
    const signed = await w.signTransaction!(tx);
    if (!unpaid.has(rid)) return null; // paid elsewhere, cancelled, or the page was left: nothing goes out
    const signature = bs58.encode(signed.signature!);
    const raw = signed.serialize().toString('base64');
    const key = stakeKey(w.publicKey!.toBase58(), rid);
    localStorage.setItem(key, JSON.stringify({ signature, raw }));
    try {
      await connRef.current.sendEncodedTransaction(raw);
    } catch (e) {
      // The network turned it down, so it did not go out. After any other error it may have: keep it and report it.
      if (e instanceof SendTransactionError && !/already been processed/.test(e.message)) {
        localStorage.removeItem(key);
        throw new Error(e.transactionError.message);
      }
    }
    // Report straight away — the server verifies on-chain itself (and keeps
    // polling), so a slow/timed-out confirm here can't strand a paid stake.
    socketRef.current?.emit('wager:deposit', { roomId: rid, signature });
    return signature;
  }, [unpaid]);

  /** On-chain wager: stake `lamports` SOL to the escrow wallet, then notify the server. */
  const depositToEscrow = useCallback(async (rid: string, escrow: string, lamports: number) => {
    const w = walletRef.current;
    const conn = connRef.current;
    if (!w.publicKey || !w.signTransaction) { setStatus('Connect your wallet to stake.'); return; }
    try {
      setStatus(`Staking ${(lamports / 1e9).toFixed(3)} SOL. Approve in your wallet…`);
      const { blockhash, lastValidBlockHeight } = await conn.getLatestBlockhash('confirmed');
      const tx = new Transaction({ feePayer: w.publicKey, blockhash, lastValidBlockHeight }).add(
        SystemProgram.transfer({ fromPubkey: w.publicKey, toPubkey: new PublicKey(escrow), lamports }),
      );
      const sig = await sendStake(rid, tx);
      if (!sig) return;
      const confirming = 'Stake sent. Confirming on-chain…';
      setStatus(confirming);
      await conn.confirmTransaction({ signature: sig, blockhash, lastValidBlockHeight }, 'confirmed').catch(() => {});
      // the server's own verdict (wager:deposit-update) may already be showing — keep it
      setStatus((s) => (s === confirming ? 'Stake sent. Waiting for your opponent…' : s));
    } catch (e) {
      const m = e instanceof Error ? e.message : 'error';
      setStatus(/user rejected|rejected the request/i.test(m) ? 'You declined the stake. Reload the page to be asked again.' : 'Stake failed: ' + m);
    }
  }, [sendStake]);

  /** Card wager: sign + send the server-built deposit of your staked card, then report it. */
  const stakeCard = useCallback(async (rid: string, txBase64: string) => {
    const w = walletRef.current;
    const conn = connRef.current;
    if (!w.publicKey || !w.signTransaction) { setStatus('Connect your wallet to stake.'); return; }
    try {
      setStatus('Putting your card in escrow. Approve in your wallet…');
      const tx = Transaction.from(Uint8Array.from(atob(txBase64), (c) => c.charCodeAt(0)));
      tx.recentBlockhash = (await conn.getLatestBlockhash('confirmed')).blockhash; // built when the terms locked
      if (!(await sendStake(rid, tx))) return;
      setStatus('Card sent. Confirming it is in escrow…');
    } catch (e) {
      const m = e instanceof Error ? e.message : 'error';
      setStatus(/user rejected|rejected the request/i.test(m) ? 'You declined the stake. Reload the page to be asked again.' : 'Stake failed: ' + m);
    }
  }, [sendStake]);

  /** The server asks for a stake, maybe not for the first time: pay it once, whatever was reloaded or opened since. */
  const payStake = useCallback(async (p: Parameters<ServerToClientEvents['wager:awaiting-deposit']>[0]) => {
    const key = stakeKey(pubkey!, p.roomId);
    const sentBefore = () => {
      const stake = savedStake(key);
      if (stake?.raw) {
        setStatus('Stake sent. Confirming on-chain…');
        connRef.current.sendEncodedTransaction(stake.raw).catch(() => {}); // the same payment again: it can only land once
      }
      return !!stake;
    };
    if (sentBefore()) return;
    unpaid.add(p.roomId);
    // on a page that was just loaded, the wallet is back a moment after the server
    while (walletRef.current.publicKey?.toBase58() !== pubkey) {
      setStatus('Connect your wallet to stake.');
      await new Promise((r) => setTimeout(r, 300));
      if (!unpaid.has(p.roomId)) return;
    }
    // one wallet window at a time over all tabs; the next in line only opens one if the stake is still to be paid
    setStatus('Approve the stake in your wallet…');
    const pay = async () => {
      if (!unpaid.has(p.roomId) || sentBefore()) return;
      await (p.cardTx ? stakeCard(p.roomId, p.cardTx) : depositToEscrow(p.roomId, p.escrow, p.lamports));
      unpaid.delete(p.roomId); // sent, declined or failed: not again until the server asks again
    };
    await (navigator.locks ? navigator.locks.request(key, pay) : pay());
  }, [pubkey, unpaid, stakeCard, depositToEscrow]);

  /** Wonder Trade: sign + send the server-built cNFT deposit, then hand the sig back. */
  const wonderDeposit = useCallback(async (p: { assetId: string; txBase64: string }) => {
    const w = walletRef.current;
    const conn = connRef.current;
    if (!w.publicKey || !w.sendTransaction) { setWonderBusy(false); setStatus('Connect your wallet first.'); return; }
    try {
      setStatus('Sending your card to escrow. Approve in your wallet…');
      const raw = Uint8Array.from(atob(p.txBase64), (c) => c.charCodeAt(0));
      const tx = Transaction.from(raw);
      const sig = await w.sendTransaction(tx, conn);
      // Server polls escrow custody itself — report now so a slow confirm can't
      // leave the card sitting in escrow unqueued.
      socketRef.current?.emit('wonder:join', { assetId: p.assetId, signature: sig });
      setStatus('Card sent to escrow. Entering the Wonder Trade queue…');
    } catch (e) {
      setWonderBusy(false);
      const m = e instanceof Error ? e.message : 'error';
      setStatus(/user rejected|rejected the request/i.test(m) ? 'You declined the deposit. Wonder Trade cancelled.' : 'Deposit failed: ' + m);
    }
  }, []);

  // Persistent socket: connect on sign-in so the lobby can receive challenges + matches.
  useEffect(() => {
    if (!signedIn || !battleWsUrl) return;
    const token = getToken();
    if (!token) return;
    const socket: BattleSocket = io(battleWsUrl, {
      auth: { token },
      // Polling first: the vercel.app edge proxy (ISP-safe front door) can't
      // carry a WebSocket upgrade; engine.io stays on long-polling behind it
      // and still upgrades to a real WebSocket when connected directly.
      transports: ['polling', 'websocket'],
      // never give up, and look often: a dropped player has 30 seconds to be back
      reconnectionDelayMax: 2_000,
    });
    socketRef.current = socket;

    socket.on('connect', () => {
      setStatus('Connected to battle server');
      // the connection dropped mid-battle: take the seat back, or hear how it ended
      if (battleRef.current) socket.emit('battle:reconnect', { roomId: battleRef.current });
      if (pubkey) void pollPendingChallenges(pubkey);
      // the server asks again for what is still open, and may not have heard of every stake that was sent
      unpaid.clear();
      const mine = stakeKey(pubkey!, '');
      for (const key of Object.keys(localStorage).filter((k) => k.startsWith(mine))) {
        const stake = savedStake(key)!;
        if (stake.raw) socket.emit('wager:deposit', { roomId: key.slice(mine.length), signature: stake.signature });
        else localStorage.removeItem(key);
      }
    });

    socket.on('disconnect', (reason) => {
      if (reason === 'io server disconnect') setStatus('Disconnected from battle server');
    });

    socket.on('connect_error', () => {
      setStatus("Can't reach the battle server. Try again in a minute.");
    });
    socket.on('queue:waiting', () => setStatus('Searching for an opponent…'));
    // sent on connecting while a battle of yours is running
    socket.on('battle:matched', (p) => {
      if (p.roomId === battleRef.current) return;
      setSearching(false);
      setActiveWager(p.wager);
      setOppName(p.opponent);
      setOppKey(p.opponent);
      setRoomId(p.roomId);
      resetBattleState();
      setStatus(`Matched vs ${short(p.opponent)}`);
      socket.emit('battle:join', { roomId: p.roomId });
      setPlaying(true);
    });
    socket.on('battle:protocol', (p) => {
      if (!p.lines.some((l) => l.startsWith('|gametype|'))) { feed(p.lines); return; }
      // joining replays the battle from its first line: be where it is at once, and play only what comes after
      side(p.lines.some((l) => l.startsWith(`|player|p2|${pubkey}`)) ? 'p2' : 'p1');
      reset(p.lines);
    });
    socket.on('battle:request', (p) => {
      const req = p.request as any;
      if (req?.side?.id === 'p1' || req?.side?.id === 'p2') side(req.side.id);
      setRequest(req);
    });
    socket.on('battle:turn', (p) => { setStatus(`Turn ${p.turn}`); setDeadline(p.deadline); });
    socket.on('battle:end', (p) => {
      if (p.roomId !== battleRef.current) return; // the end of an older battle, while another one is on
      setEnded({ roomId: p.roomId, winner: p.winner, reason: p.reason });
      setRequest(null); setDeadline(null); setPlaying(false);
      setStatus(p.winner ? `Winner: ${short(p.winner)}` : 'The battle ended in a tie');
      refreshBalance();
    });
    socket.on('battle:record', (p) => setEnded((e) => (e?.roomId === p.roomId ? { ...e, record: p.record } : e)));
    socket.on('battle:error', (p) => {
      if (p.roomId) unpaid.delete(p.roomId);
      setStatus(p.message); setSearching(false);
    });

    socket.on('negotiation:update', (p) => {
      if (pubkey) {
        iAmChallenger.current = p.challengerPubkey === pubkey;
        if (p.challengeePubkey === pubkey) setOppKey(p.challengerPubkey);
      }
      setChallengeId(p.challengeId);
      setNego({
        status: p.status,
        wager: p.wager,
        challengerAccepted: p.challengerAccepted,
        challengeeAccepted: p.challengeeAccepted,
      });
      if (p.wager.type === 'crypto') {
        setWkind('crypto');
        setWamount((p.wager.amount ?? 0) / 1_000_000_000);
      }
      if (p.status === 'REJECTED' || p.status === 'EXPIRED') {
        setStatus(`Negotiation ${p.status.toLowerCase()}`);
        setTimeout(() => { setNego(null); setChallengeId(null); }, 1800);
      } else {
        setStatus(iAmChallenger.current ? 'Challenge sent. Waiting for the opponent…' : 'Incoming challenge. Review terms below');
      }
    });
    socket.on('negotiation:locked', (p) => {
      setSearching(false);
      setActiveWager(p.wager);
      setRoomId(p.roomId);
      setNego(null); setChallengeId(null);
      if (p.opponent) { setOppName(p.opponent); setOppKey(p.opponent); }
      resetBattleState();
      setStatus('Terms locked. Battle starting…');
      flashVs();
      socket.emit('battle:join', { roomId: p.roomId });
      setPlaying(true);
    });
    // On-chain wager: each player must stake to escrow before the battle starts.
    socket.on('wager:awaiting-deposit', (p) => {
      setSearching(false);
      setNego(null); setChallengeId(null);
      if (p.assetId && !p.cardTx) setStatus('Waiting for your opponent to put their card in escrow…');
      else void payStake(p);
    });
    socket.on('wager:deposit-update', (p) => {
      if (p.youDeposited) unpaid.delete(p.roomId);
      const key = stakeKey(pubkey!, p.roomId);
      if (p.signature && savedStake(key)?.signature === p.signature) {
        if (p.youDeposited) localStorage.setItem(key, JSON.stringify({ signature: p.signature }));
        else localStorage.removeItem(key);
      }
      if (p.message) setStatus('Stake not accepted: ' + p.message);
      else if (p.bothDeposited) setStatus('Both staked. Battle starting…');
      else if (p.youDeposited) setStatus('Stake confirmed. Waiting for your opponent…');
    });

    // ---- Wonder Trade ----
    socket.on('wonder:tx', (p) => { void wonderDeposit(p); });
    socket.on('wonder:update', (p) => {
      setWonderBusy(false);
      setWonderState(p);
      if (p.status === 'error') setStatus('Wonder Trade: ' + (p.message ?? 'error'));
      else if (p.status === 'queued') setStatus('Card in escrow. Waiting for a trade partner…');
      else if (p.status === 'matched') setStatus('Wonder Trade complete. You got a new card.');
      else if (p.status === 'refunded') setStatus('Your card was returned to your wallet.');
    });

    return () => { socket.disconnect(); socketRef.current = null; unpaid.clear(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signedIn, battleWsUrl, pubkey, pollPendingChallenges, wonderDeposit, flashVs]);

  // Poll for challenges missed while the socket was down or the tab was closed.
  useEffect(() => {
    if (!signedIn || !pubkey || playing) return;
    const id = setInterval(() => { void pollPendingChallenges(pubkey); }, 5000);
    return () => clearInterval(id);
  }, [signedIn, pubkey, playing, pollPendingChallenges]);

  async function findWagerMatch() {
    const socket = socketRef.current;
    if (!socket) { setStatus('Reconnecting…'); return; }
    const team = await apiClient.getTeam();
    if (team.assetIds.length === 0) { setStatus('Build a team first (Team tab)'); return; }
    const wager = buildWager();
    if (!wager) { setStatus('Set a valid SOL stake first.'); return; }
    if (wager.type === 'card') { setStatus('Card stakes need a specific opponent. Switch to “Challenge a trainer”.'); return; }
    resetBattleState();
    setActiveWager(wager);
    setSearching(true);
    setStatus('Searching for a trainer staking the same…');
    socket.emit('queue:joinWager', { wager });
  }

  function cancelSearch() {
    socketRef.current?.emit('queue:leaveWager');
    setSearching(false);
    setStatus('Ready');
  }

  function buildWager(): WagerTerms | null {
    if (wkind === 'crypto') {
      if (wamount <= 0) return null;
      return { type: 'crypto', amount: Math.round(wamount * 1_000_000_000) };
    }
    if (wkind === 'card' && wcard) return { type: 'card', assetId: wcard };
    return null;
  }

  const wagerReady =
    oppKey.trim().length >= 32 && oppKey.trim() !== pubkey &&
    (wkind === 'card' ? !!wcard : wamount > 0);

  async function sendChallenge() {
    const socket = socketRef.current;
    if (!socket || !wagerReady) return;
    setBusy(true);
    setStatus('Opening challenge…');
    try {
      const wager = buildWager();
      if (!wager) { setStatus('Set a valid stake first.'); return; }
      const { challengeId: id } = await apiClient.challenge(oppKey.trim(), wager);
      iAmChallenger.current = true;
      setChallengeId(id);
      setNego({ status: 'PENDING', wager, challengerAccepted: false, challengeeAccepted: false });
      socket.emit('negotiation:propose', { challengeId: id, wager });
      setStatus('Challenge sent. Waiting for the opponent…');
    } catch (e) {
      setStatus(e instanceof Error ? e.message : 'Challenge failed');
    } finally {
      setBusy(false);
    }
  }

  function counterOffer() {
    if (!socketRef.current || !challengeId) return;
    const wager = buildWager();
    if (!wager) { setStatus('Set a valid stake first.'); return; }
    socketRef.current.emit('negotiation:propose', { challengeId, wager });
    setStatus('Counter-offer sent…');
  }
  function acceptTerms() {
    if (!socketRef.current || !challengeId) return;
    socketRef.current.emit('negotiation:accept', { challengeId });
    setStatus('Accepted. Waiting for the opponent…');
  }
  function rejectTerms() {
    if (!socketRef.current || !challengeId) return;
    socketRef.current.emit('negotiation:reject', { challengeId });
    setNego(null); setChallengeId(null); setStatus('Ready');
  }

  function leaveBattle() {
    setPlaying(false); setEnded(null); setRoomId(null);
    resetBattleState();
    setStatus('Ready'); setActiveWager({ type: 'crypto', amount: Math.round(wamount * 1_000_000_000) }); setOppName(null);
  }

  function choose(choice: string) {
    if (socketRef.current && roomId) {
      socketRef.current.emit('battle:choice', { roomId, choice });
      setRequest(null); setDeadline(null);
      setStatus('Waiting for opponent…');
    }
  }

  // `signedIn` comes from localStorage, so the server always renders the
  // signed-out gate. Render the same thing on the client's first (hydration)
  // pass — even a late-hydrating subtree — or React logs a mismatch and
  // re-renders the whole page (slowest on mobile).
  if (!signedIn || !hydrated) {
    return (
      <PageShell>
        <SignInGate title="Arena" host="leaguestaff" text="Sign in to stake SOL or a card against another trainer." />
      </PageShell>
    );
  }

  const secs = deadline ? Math.max(0, Math.ceil((deadline - now) / 1000)) : null;
  const playableCards = (assets?.cards ?? []).filter((c) => c.playable && c.speciesId);

  const myAccepted = nego ? (iAmChallenger.current ? nego.challengerAccepted : nego.challengeeAccepted) : false;
  const oppAccepted = nego ? (iAmChallenger.current ? nego.challengeeAccepted : nego.challengerAccepted) : false;
  const incomingChallenge = !!nego && !iAmChallenger.current;

  // Full-screen VS visuals: matchmaking radar while searching, clash splash on lock.
  const stakeLabel =
    activeWager.type === 'crypto' && (activeWager.amount ?? 0) > 0
      ? `${(activeWager.amount ?? 0) / 1_000_000_000} SOL each is at stake.`
      : activeWager.type === 'card'
        ? 'A card is at stake.'
        : 'FRIENDLY MATCH';
  const searchStake = wkind === 'crypto' ? `You stake ${wamount} SOL.` : 'You stake a card.';
  const vsOverlay = (
    <>
      {searching && !playing && (
        <VsOverlay
          mode="searching"
          meName={me?.username ?? null}
          mePubkey={pubkey}
          oppName={null}
          oppPubkey={null}
          stake={searchStake}
          onCancel={cancelSearch}
        />
      )}
      {vsLocked && (
        <VsOverlay
          mode="locked"
          meName={me?.username ?? null}
          mePubkey={pubkey}
          oppName={oppUser?.username ?? oppDisplayName}
          oppPubkey={oppKey || oppName}
          stake={stakeLabel}
        />
      )}
    </>
  );

  // ---------- LOBBY ----------
  if (!playing && !ended) {
    return (
      <PageShell>
        {vsOverlay}
        <BattleLobby
          pubkey={pubkey}
          status={status}
          searching={searching}
          onCancelSearch={cancelSearch}
          oppKey={oppKey}
          onOppKey={setOppKey}
          oppName={oppDisplayName}
          onOppName={setOppDisplayName}
          wmode={wmode}
          onWmode={setWmode}
          onFindWagerMatch={() => void findWagerMatch()}
          wkind={wkind}
          onWkind={setWkind}
          wamount={wamount}
          onWamount={setWamount}
          wcard={wcard}
          onWcard={setWcard}
          playableCards={playableCards}
          wagerReady={wagerReady}
          busy={busy}
          onSendChallenge={() => void sendChallenge()}
          nego={nego}
          myAccepted={myAccepted}
          oppAccepted={oppAccepted}
          incomingChallenge={incomingChallenge}
          onAccept={acceptTerms}
          onCounter={counterOffer}
          onReject={rejectTerms}
          assets={assets}
          me={me}
          oppUser={oppUser}
          wonderCard={wonderCard}
          onWonderCard={setWonderCard}
          onWonderJoin={() => {
            if (!wonderCard) return;
            setWonderBusy(true);
            socketRef.current?.emit('wonder:intent', { assetId: wonderCard });
          }}
          onWonderLeave={() => socketRef.current?.emit('wonder:leave')}
          wonderBusy={wonderBusy}
          wonderState={wonderState}
        />
      </PageShell>
    );
  }

  // ---------- BATTLE ----------
  const foe = foeLabel.current ?? (oppName ? short(oppName) : 'your opponent');
  const iWon = !!ended?.winner && ended.winner === field.names[myId];
  const stake = activeWager.type === 'crypto' ? formatCryptoWager(activeWager.amount ?? 0, true) : null;
  const result = ended && {
    won: ended.winner ? iWon : null,
    record: ended.record,
    lines: [
      !ended.winner ? 'It’s a draw!' : iWon ? `You defeated ${foe.toUpperCase()}!` : `You have no Pokémon left. ${foe.toUpperCase()} wins!`,
      ...(activeWager.type === 'none' || !ended.winner ? [] : stake
        ? [iWon ? `You got ${stake} for winning, minus the fee.` : `You paid out ${stake}.`]
        : [iWon ? 'The staked card is yours.' : 'The staked card goes to the winner.']),
    ],
  };
  return (
    <PageShell>
      {vsOverlay}
      <div className="bs-wrap">
        <BattleScreen
          {...playback} secs={request ? secs : null}
          place={placeOf(roomId ?? ended?.roomId ?? null)} foeSprite={trainerSprite(oppKey || oppName)} request={request}
          waitText={request?.wait || (field.turn > 0 && !request) ? 'Waiting for your opponent…' : status} result={result}
          onChoose={choose} onLeave={leaveBattle}
        />
        <aside className="bs-side">
          <div className="bs-vs">
            <strong>{me?.username ?? 'You'}</strong><span>vs</span><strong>{foe}</strong>
            <dl>
              {activeWager.type !== 'none' && <div><dt>Stake</dt><dd>{stake ?? 'A card'}</dd></div>}
              <div><dt>Turn</dt><dd>{field.turn || '-'}</dd></div>
              <div><dt>Time</dt><dd className={secs != null && secs <= 10 ? 'is-low' : undefined}>{secs == null || ended ? '-' : `${secs} s`}</dd></div>
            </dl>
          </div>
          <div className="bs-history">
            <h2>Battle log</h2>
            <div>{[...logLines].reverse().map((l, i) => <p key={logLines.length - i}>{l}</p>)}</div>
          </div>
        </aside>
      </div>
    </PageShell>
  );
}
