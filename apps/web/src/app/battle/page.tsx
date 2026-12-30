'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { io, type Socket } from 'socket.io-client';
import { useConnection, useWallet } from '@solana/wallet-adapter-react';
import { PublicKey, SystemProgram, Transaction } from '@solana/web3.js';
import type { ClientToServerEvents, ServerToClientEvents, Negotiation, WagerTerms } from '@battler/core';
import { apiClient, getToken } from '@/lib/api';
import { useAppData } from '@/components/AppDataProvider';
import { useSession } from '@/components/Providers';
import { payout } from '@/lib/payout';
import { useBattlePlayer } from '@/lib/useBattlePlayer';
import { useLeaveQuestion } from '@/lib/useLeaveQuestion';
import { BattleLobby } from '@/components/battle/BattleLobby';
import { VsOverlay } from '@/components/battle/VsOverlay';
import { BattleScreen } from '@/components/battle/BattleScreen';
import { formatCryptoWager, short } from '@/components/battle/shared';
import { PageShell, SignInGate } from '@/components/ui';

type BattleSocket = Socket<ServerToClientEvents, ClientToServerEvents>;
/* eslint-disable @typescript-eslint/no-explicit-any */ // sim request is dynamic JSON

interface NegoView { status: string; wager: WagerTerms; challengerAccepted: boolean; challengeeAccepted: boolean }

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
  // messages name the other trainer: blue sent out Mewtwo!
  const foeLabel = useRef<string | null>(null);
  const { feed, side, reset, typing: _typing, ...playback } = useBattlePlayer((text, f, me) =>
    foeLabel.current ? text.replace(short(f.names[me === 'p1' ? 'p2' : 'p1']), foeLabel.current) : text);
  const { field, myId } = playback;
  const [request, setRequest] = useState<any | null>(null);

  const [status, setStatus] = useState('Ready');
  const [roomId, setRoomId] = useState<string | null>(null);
  const [playing, setPlaying] = useState(false);
  const [searching, setSearching] = useState(false);
  // Both stakes are on their way into escrow. `in`: ours is there. `known`: this is someone we challenged or who challenged us. `away`: closed, the ticket has the news.
  const [staking, setStaking] = useState<{ in: boolean; stake: string | null; known: boolean; away?: boolean } | null>(null);
  const [deadline, setDeadline] = useState<number | null>(null);
  const [now, setNow] = useState(Date.now());
  const [ended, setEnded] = useState<{ roomId: string; winner: string | null; reason: string; record?: string } | null>(null);
  const [oppName, setOppName] = useState<string | null>(null);

  // ---- lobby / wager ----
  const { assets } = useAppData();
  const [oppKey, setOppKey] = useState('');
  const [picked, setPicked] = useState<{ key: string; name: string | null } | null>(null);
  const oppDisplayName = picked?.key === oppKey ? picked.name : null; // never the last opponent's name on this one
  const [wmode, setWmode] = useState<'random' | 'specific' | 'wonder'>('random');
  const [wkind, setWkind] = useState<'crypto' | 'card'>('crypto');
  const [wamount, setWamount] = useState(0.05);
  const [wcard, setWcard] = useState<string | null>(null);
  const [challengeId, setChallengeId] = useState<string | null>(null);
  const [nego, setNego] = useState<NegoView | null>(null);
  const [activeWager, setActiveWager] = useState<WagerTerms>({ type: 'crypto', amount: 50_000_000 });
  const [busy, setBusy] = useState(false);
  const [battleWsUrl, setBattleWsUrl] = useState<string | null>(null);

  useLeaveQuestion(playing && !ended, 'Leave this battle? If you aren’t back within 30 seconds, you lose it.');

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
  const [lastUser, setOppUser] = useState<{ pubkey: string; username: string | null; rating: number } | null>(null);
  const oppUser = lastUser?.pubkey === oppKey ? lastUser : null;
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
      setPicked({ key: opp.trim(), name: sp.get('name') });
      setWmode('specific');
    }
  }, []);

  const socketRef = useRef<BattleSocket | null>(null);
  const challengeIdRef = useRef<string | null>(null);
  challengeIdRef.current = challengeId;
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
      if (!active) return;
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

  /** On-chain wager: stake `lamports` SOL to the escrow wallet, then notify the server. */
  const depositToEscrow = useCallback(async (rid: string, escrow: string, lamports: number) => {
    const w = walletRef.current;
    const conn = connRef.current;
    if (!w.publicKey || !w.sendTransaction) { setStatus('Connect your wallet to stake.'); return; }
    try {
      setStatus(`Staking ${formatCryptoWager(lamports, true)}. Approve in your wallet…`);
      const { blockhash, lastValidBlockHeight } = await conn.getLatestBlockhash('confirmed');
      const tx = new Transaction({ feePayer: w.publicKey, blockhash, lastValidBlockHeight }).add(
        SystemProgram.transfer({ fromPubkey: w.publicKey, toPubkey: new PublicKey(escrow), lamports }),
      );
      const sig = await w.sendTransaction(tx, conn);
      // Report straight away — the server verifies on-chain itself (and keeps
      // polling), so a slow/timed-out confirm here can't strand a paid stake.
      socketRef.current?.emit('wager:deposit', { roomId: rid, signature: sig });
      const confirming = 'Stake sent. Confirming on-chain…';
      setStatus(confirming);
      await conn.confirmTransaction({ signature: sig, blockhash, lastValidBlockHeight }, 'confirmed').catch(() => {});
      // the server's own verdict (wager:deposit-update) may already be showing — keep it
      setStatus((s) => (s === confirming ? 'Stake sent. Waiting for your opponent…' : s));
    } catch (e) {
      const m = e instanceof Error ? e.message : 'error';
      setStatus(/user rejected|rejected the request/i.test(m) ? 'You declined the stake. Wager cancelled.' : 'Stake failed: ' + m);
    }
  }, []);

  /** Card wager: sign + send the server-built deposit of your staked card, then report it. */
  const stakeCard = useCallback(async (rid: string, txBase64: string) => {
    const w = walletRef.current;
    const conn = connRef.current;
    if (!w.publicKey || !w.sendTransaction) { setStatus('Connect your wallet to stake.'); return; }
    try {
      setStatus('Putting your card in escrow. Approve in your wallet…');
      const tx = Transaction.from(Uint8Array.from(atob(txBase64), (c) => c.charCodeAt(0)));
      const sig = await w.sendTransaction(tx, conn);
      socketRef.current?.emit('wager:deposit', { roomId: rid, signature: sig });
      setStatus('Card sent. Confirming it is in escrow…');
    } catch (e) {
      const m = e instanceof Error ? e.message : 'error';
      setStatus(/user rejected|rejected the request/i.test(m) ? 'You declined the stake. Wager cancelled.' : 'Stake failed: ' + m);
    }
  }, []);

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
      reconnection: true,
      reconnectionAttempts: 8,
    });
    socketRef.current = socket;

    socket.on('connect', () => {
      setStatus('Connected to battle server'); setStaking(null); // the server says again which stakes are open
      if (pubkey) void pollPendingChallenges(pubkey);
    });

    socket.on('disconnect', (reason) => {
      if (reason === 'io server disconnect') setStatus('Disconnected from battle server');
    });

    socket.on('connect_error', () => {
      setStatus("Can't reach the battle server. Try again in a minute.");
    });
    socket.on('queue:waiting', () => setStatus('Searching for an opponent…'));
    socket.on('battle:matched', (p) => {
      setSearching(false);
      setActiveWager(p.wager);
      setOppName(p.opponent);
      setOppKey(p.opponent);
      setRoomId(p.roomId);
      resetBattleState();
      setStatus(`Matched vs ${short(p.opponent)}`);
      flashVs();
      socket.emit('battle:join', { roomId: p.roomId });
      setPlaying(true);
    });
    socket.on('battle:protocol', (p) => feed(p.lines));
    socket.on('battle:request', (p) => {
      const req = p.request as any;
      if (req?.side?.id === 'p1' || req?.side?.id === 'p2') side(req.side.id);
      setRequest(req);
    });
    socket.on('battle:turn', (p) => { setStatus(`Turn ${p.turn}`); setDeadline(p.deadline); });
    socket.on('battle:end', (p) => {
      setEnded({ roomId: p.roomId, winner: p.winner, reason: p.reason });
      setRequest(null); setDeadline(null); setPlaying(false);
      setStatus(p.winner ? `Winner: ${short(p.winner)}` : 'The battle ended in a tie');
      refreshBalance();
    });
    socket.on('battle:record', (p) => setEnded((e) => (e?.roomId === p.roomId ? { ...e, record: p.record } : e)));
    socket.on('battle:error', (p) => { setStatus(p.message); setSearching(false); setStaking(null); });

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
      setSearching(false); setStaking(null);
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
      const known = !!challengeIdRef.current;
      setSearching(false);
      setStaking((s) => ({ in: false, stake: p.assetId ? null : formatCryptoWager(p.lamports, true), known: known || !!s?.known }));
      setNego(null); setChallengeId(null);
      if (p.cardTx) void stakeCard(p.roomId, p.cardTx);
      else if (p.assetId) setStatus('Waiting for your opponent to put their card in escrow…');
      else void depositToEscrow(p.roomId, p.escrow, p.lamports);
    });
    socket.on('wager:deposit-update', (p) => {
      if (p.youDeposited && !p.bothDeposited) setStaking((s) => ({ stake: null, known: false, ...s, in: true }));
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

    return () => { socket.disconnect(); socketRef.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signedIn, battleWsUrl, pubkey, pollPendingChallenges, wonderDeposit, flashVs]);

  // Poll for challenges missed while the socket was down or the tab was closed.
  useEffect(() => {
    if (!signedIn || !pubkey || playing) return;
    const id = setInterval(() => { void pollPendingChallenges(pubkey); }, 5000);
    return () => clearInterval(id);
  }, [signedIn, pubkey, playing, pollPendingChallenges]);

  // The server drops a search together with the connection: ask again once it is back. Not at once: it may have found
  // someone just before, and it pairs whoever is in the queue, so nobody may be in it with a match already (two stakes).
  useEffect(() => {
    const socket = socketRef.current;
    if (!searching || !socket) return;
    let t: ReturnType<typeof setTimeout> | undefined;
    const again = () => { clearTimeout(t); t = setTimeout(() => { socket.emit('queue:joinWager', { wager: activeWager }); }, 3000); };
    socket.on('connect', again);
    return () => { socket.off('connect', again); clearTimeout(t); if (t) socket.emit('queue:leaveWager'); };
  }, [searching, activeWager]);

  async function findWagerMatch() {
    // on a page that only just opened, the connection may still be on its way
    if (!socketRef.current?.connected) { setBusy(true); setStatus('Connecting to the battle server…'); }
    for (let i = 0; i < 20 && !socketRef.current?.connected; i++) await new Promise((r) => setTimeout(r, 250));
    setBusy(false);
    const socket = socketRef.current;
    if (!socket?.connected) { setStatus("Can't reach the battle server. Try again in a minute."); return; }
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
        <SignInGate title="Battle" text="Sign in to stake SOL or a card against another trainer." />
      </PageShell>
    );
  }

  const secs = deadline ? Math.max(0, Math.ceil((deadline - now) / 1000)) : null;
  const playableCards = (assets?.cards ?? []).filter((c) => c.playable && c.speciesId);

  const myAccepted = nego ? (iAmChallenger.current ? nego.challengerAccepted : nego.challengeeAccepted) : false;
  const oppAccepted = nego ? (iAmChallenger.current ? nego.challengeeAccepted : nego.challengerAccepted) : false;
  const incomingChallenge = !!nego && !iAmChallenger.current;

  // what is staked, as said on the way in, during the battle and after it
  const lamports = activeWager.type === 'crypto' ? activeWager.amount ?? 0 : 0;
  const stake = lamports > 0 ? formatCryptoWager(lamports, true) : null;
  const pot = lamports > 0 ? formatCryptoWager(lamports * 2, true) : activeWager.type === 'card' ? 'One card' : null;
  const vsMode = vsLocked ? 'locked' : playing ? null : searching ? 'searching' : staking && !staking.away ? (staking.in ? 'staked' : 'staking') : null;
  const oppKnown = vsLocked || staking?.known;
  const vsOverlay = vsMode && (
    <VsOverlay
      mode={vsMode}
      say={status}
      meName={me?.username ?? null}
      mePubkey={pubkey}
      oppName={oppKnown ? oppUser?.username ?? oppDisplayName : null}
      oppPubkey={oppKnown ? oppKey || oppName : null}
      stake={staking ? staking.stake : stake}
      pot={pot}
      onClose={vsLocked ? undefined : searching ? cancelSearch : () => setStaking((s) => s && { ...s, away: true })}
    />
  );

  // ---------- LOBBY ----------
  if (!playing && !ended) {
    return (
      <PageShell>
        {vsOverlay}
        <BattleLobby
          pubkey={pubkey}
          status={status}
          oppKey={oppKey}
          oppName={oppDisplayName}
          onOpponent={(key, name) => { setOppKey(key); setPicked({ key, name }); }}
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
  const result = ended && {
    won: ended.winner ? iWon : null,
    record: ended.record,
    lines: [
      !ended.winner ? 'It’s a tie' : iWon ? `You beat ${foe}` : `${foe} wins`,
      ...(!pot ? [] : !ended.winner ? ['Both stakes go back.'] : stake
        ? [iWon ? `You get ${formatCryptoWager(payout(lamports / 1e9).winner * 1e9, true)}: both stakes, less the fee.` : `Your ${stake} went to the winner.`]
        : [iWon ? 'The staked card is yours.' : 'The staked card goes to the winner.']),
    ],
  };
  return (
    <PageShell>
      {vsOverlay}
      <div className="bs-live">
        <BattleScreen
          {...playback} secs={request && !ended ? secs : null} names={{ me: me?.username ?? 'You', foe }} pot={pot ?? undefined} request={request}
          waitText={request?.wait || (field.turn > 0 && !request) ? 'Waiting for your opponent…' : status} result={result}
          onChoose={choose} onLeave={leaveBattle}
        />
      </div>
    </PageShell>
  );
}
