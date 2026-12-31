'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useConnection } from '@solana/wallet-adapter-react';
import { LAMPORTS_PER_SOL, PublicKey } from '@solana/web3.js';
import { useNetwork, useSession } from '@/components/Providers';
import { Tour, type TourStep } from '@/components/Tour';
import { useAppData } from '@/components/AppDataProvider';
import { CopyAddress } from '@/components/CopyAddress';
import { Num } from '@/components/Num';
import { Scan } from '@/components/Scan';
import { Sparkline } from '@/components/Sparkline';
import { apiClient, type Account } from '@/lib/api';
import type { ActivityEvent, BattleRecord } from '@battler/repositories';
import { cardTitle, scan } from '@/lib/cardLook';
import { printPriceLamports, splitSale } from '@/lib/market/devnetOffers';
import { payout } from '@/lib/payout';
import { SignInGate } from '@/components/ui';
import './dashboard.css';

const TOUR_KEY = 'battler_tour_v1';
/** The first-visit tour, in the order a new trainer needs it. Pairs like "desktop, phone" light whichever is on screen. */
const TOUR: TourStep[] = [
  { title: 'Welcome', text: 'A quick look at how everything works.' },
  { sel: '.db-worth', title: 'What you own', text: 'Your test SOL, cards and coins added up. Each slice of the bar is one of your cards, as wide as its share. Out of SOL? The faucet link here gets you more, free.' },
  { sel: '.db-record', title: 'Your record', text: 'Your rating and results. Every battle you finish counts here.' },
  { sel: '.db-team', title: 'Your team', text: 'The six cards you take into battle. Each one fights as the Pokémon on it.' },
  { sel: '[data-tour="cards"]', title: 'Your other cards', text: 'Everything else in your wallet. Swap any of them into your team.' },
  { sel: '.db-actions a[href="/battle"]', title: 'Battle', text: 'Six against six, against another player. You both put in SOL, or one of you stakes a card. Escrow holds it and pays the winner.' },
  { sel: '.db-actions a[href="/market"]', title: 'The market', text: 'Buy a card with test SOL, or sell yours to other players. Every purchase comes with its on-chain receipt.' },
  { sel: '.db-actions a[href="/launch"]', title: 'Launch a coin', text: 'Start a Pokémon-themed coin. Its trading fees buy the card you pick and keep it on show.' },
  { sel: '.nv-links, .bottom-nav', title: 'Everything else', text: 'Team, friends, the Pokédex, the launchpad and the docs live here. On a phone, tap More.' },
  { sel: '.nv-me, .nv-mobile-me', title: 'Your account', text: 'Settings and sign out. You can replay this tour from the bottom of this page.' },
];

/** The most slices the bar shows; the rest of a big collection is one slice more. */
const SLICES = 24;

type Coin = {
  mint: string; name: string; symbol: string; image: string;
  priceQuote: number | null; marketCapQuote: number | null; curveProgress: number | null;
  spark: number[]; uiAmount?: number;
};

const sol = (n: number | null | undefined, digits = 4) =>
  n == null ? '—' : n.toLocaleString(undefined, { maximumFractionDigits: n < 1 ? digits : 2 });
const short = (k: string) => `${k.slice(0, 4)}…${k.slice(-4)}`;
const ago = (sec: number | null | undefined) => {
  if (!sec) return 'pending';
  const m = Math.max(0, Math.round((Date.now() / 1000 - sec) / 60));
  return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} d ago`;
};
const change = (spark: number[]) =>
  spark.length > 1 && spark[0] ? ((spark[spark.length - 1]! - spark[0]) / spark[0]) * 100 : null;

const who = (e: ActivityEvent) => e.otherName ?? (e.other === 'BOT' ? 'the bot' : e.other ? short(e.other) : 'another player');
const isBattle = (e: ActivityEvent) => e.kind === 'won' || e.kind === 'lost' || e.kind === 'tie';
/** an activity row in words: what happened, then what it was about */
const what = (e: ActivityEvent) =>
  e.kind === 'won' ? `Beat ${who(e)}`
  : e.kind === 'lost' ? `Lost to ${who(e)}`
  : e.kind === 'tie' ? `Tied with ${who(e)}`
  : e.kind === 'bought' ? `Bought ${e.name}`
  : e.kind === 'sold' ? `Sold ${e.name}`
  : `Got ${e.card ?? 'a card'}`;
const about = (e: ActivityEvent) =>
  e.kind === 'bought' ? (e.other ? `From ${who(e)}` : 'A house print')
  : e.kind === 'sold' ? `To ${who(e)}`
  : e.kind === 'traded' ? `Wonder Trade for your ${e.name ?? 'card'}`
  : e.lamports ? `${sol(e.lamports / LAMPORTS_PER_SOL)} SOL each` : e.card ? `${e.card} at stake` : 'No stake';
/** what it did to your balance, in SOL, after fees; 0 when nothing moved */
const moved = (e: ActivityEvent) => {
  const n = (e.lamports ?? 0) / LAMPORTS_PER_SOL;
  return e.kind === 'won' ? payout(n).winner - n : e.kind === 'sold' ? splitSale(e.lamports ?? 0).seller / LAMPORTS_PER_SOL
    : e.kind === 'lost' || e.kind === 'bought' ? -n : 0;
};

export default function DashboardPage() {
  const { signedIn, pubkey } = useSession();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  if (!mounted) return <div className="db" aria-busy="true" />;
  if (!signedIn || !pubkey) {
    return (
      <SignInGate title="Your dashboard" text="Sign in to see your cards, your SOL, your battles and the coins you hold, all in one place." />
    );
  }
  return <Dashboard pubkey={pubkey} />;
}

function Dashboard({ pubkey }: { pubkey: string }) {
  const { connection } = useConnection();
  const network = useNetwork();
  const { assets, teamIds, syncing } = useAppData();
  const router = useRouter();
  const [profile, setProfile] = useState<{ username: string | null; rating: number; account: Account | null } | null>(); // null: it couldn't be loaded
  const [balance, setBalance] = useState<number | null>(null);
  const [coins, setCoins] = useState<{ holdings: Coin[]; created: Coin[] } | null>(null);
  const [listed, setListed] = useState<number | null>(null);
  const [tour, setTour] = useState(false);
  const [act, setAct] = useState<{ record: BattleRecord | null; events: ActivityEvent[] } | null>(null);
  const devnet = network?.mode !== 'mainnet';
  useEffect(() => { if (!window.localStorage.getItem(TOUR_KEY)) setTour(true); }, []);
  const endTour = () => { window.localStorage.setItem(TOUR_KEY, '1'); setTour(false); };

  useEffect(() => {
    let alive = true;
    apiClient.getProfile().then((p) => {
      if (!alive) return;
      // a Privy sign-up that has not picked its username yet finishes on /welcome
      if (p.account?.privyUserId && !p.account.onboardedAt) router.replace('/welcome');
      setProfile(p);
    }).catch(() => alive && setProfile(null));
    apiClient.myListings().then((r) => alive && setListed(r.listings.filter((l) => l.status === 'active').length)).catch(() => {});
    fetch(`/api/launch/portfolio?owner=${pubkey}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { holdings?: Coin[]; created?: Coin[] } | null) => alive && setCoins({ holdings: d?.holdings ?? [], created: d?.created ?? [] }))
      .catch(() => alive && setCoins({ holdings: [], created: [] }));
    const loadBalance = () =>
      connection.getBalance(new PublicKey(pubkey), 'confirmed').then((l) => alive && setBalance(l / LAMPORTS_PER_SOL)).catch(() => {});
    void loadBalance();
    apiClient.activity().then((a) => alive && setAct(a)).catch(() => alive && setAct({ record: null, events: [] }));
    const t = window.setInterval(loadBalance, 20_000);
    window.addEventListener('balance-refresh', loadBalance);
    return () => { alive = false; window.clearInterval(t); window.removeEventListener('balance-refresh', loadBalance); };
  }, [pubkey, connection, router]);

  const cards = assets?.cards ?? [];
  const ready = cards.filter((c) => assets?.profiles[c.assetId]);
  const team = teamIds.flatMap((id) => ready.find((c) => c.assetId === id) ?? []);
  const bench = ready.filter((c) => !teamIds.includes(c.assetId));
  // valuation basis, stated on the page: cards at their house-print price (by rarity), coins at their current price
  const priced = ready.map((c) => ({ c, v: printPriceLamports(c.rarity) / LAMPORTS_PER_SOL })).sort((a, b) => b.v - a.v);
  const cardsValue = priced.reduce((s, { v }) => s + v, 0);
  const restValue = priced.slice(SLICES).reduce((s, { v }) => s + v, 0);
  const held = coins?.holdings.map((c) => ({ c, v: (c.uiAmount ?? 0) * (c.priceQuote ?? 0) })).filter(({ v }) => v > 0) ?? [];
  const coinValue = held.reduce((s, { v }) => s + v, 0);
  const worth = balance == null || !assets || !coins ? null : balance + coinValue + cardsValue;
  const share = (v: number) => (worth ? ` ${Math.round((v / worth) * 100)}%` : '');
  const account = profile?.account ?? null;
  const name = account?.displayName ?? profile?.username ?? (profile === undefined ? '' : short(pubkey));
  const record = act?.record;

  return (
    <div className="db">
      <Tour steps={TOUR} open={tour} onClose={endTour} />

      <header className="db-top">
        <div className="db-me">
          <span className="avatar" aria-hidden>{name.slice(0, 1).toUpperCase()}</span>
          <div>
            <h1>{name || <span className="skeleton" aria-label="Loading your name" role="img" />}</h1>
            <p>
              {account?.displayName && profile?.username && <span>@{profile.username}</span>}
              <CopyAddress address={pubkey} />
              {profile && !profile.username && <Link href="/friends">Claim a username</Link>}
            </p>
          </div>
        </div>
        <nav className="db-actions" aria-label="Things to do">
          <Link href="/battle" className="btn accent">Battle</Link>
          <Link href="/market" className="btn">Buy a card</Link>
          <Link href="/launch" className="btn">Launch a coin</Link>
        </nav>
      </header>

      <section className="db-worth">
        <div className="db-sum">
          <h2 className="db-total">{worth == null ? <span className="skeleton" aria-label="Adding it up" role="img" /> : <Num value={worth} digits={worth < 1 ? 3 : 2} />} <small>SOL net worth</small></h2>
          <dl className="db-record">
            <div><dt>Rating</dt><dd>{profile?.rating ?? '…'}</dd></div>
            <div><dt>Won</dt><dd>{act ? record?.won ?? 0 : '…'}</dd></div>
            <div><dt>Lost</dt><dd>{act ? record?.lost ?? 0 : '…'}</dd></div>
            {!!record?.tied && <div><dt>Tied</dt><dd>{record.tied}</dd></div>}
          </dl>
        </div>
        <div className="db-strip" aria-busy={worth == null}>
          {!!worth && (
            <>
              {!!balance && <span className="is-sol" style={{ flexGrow: balance / worth }} title={`${sol(balance)} SOL in your wallet`}><b>SOL</b></span>}
              {priced.slice(0, SLICES).map(({ c, v }) => (
                <Link
                  key={c.assetId} href={`/collection?card=${c.assetId}`} className="is-card" title={`${cardTitle(c.cardName, c.set)}, ${sol(v)} SOL`}
                  aria-label={`${cardTitle(c.cardName, c.set)}, ${sol(v)} SOL`} style={{ flexGrow: v / worth, backgroundImage: c.cardImageUrl ? `url("${scan(c.cardImageUrl, 480)}")` : undefined }}
                />
              ))}
              {restValue > 0 && <span style={{ flexGrow: restValue / worth }} title={`${priced.length - SLICES} more cards, ${sol(restValue)} SOL`} />}
              {held.map(({ c, v }) => (
                <Link
                  key={c.mint} href={`/token/${c.mint}`} className="is-coin" title={`${c.name}, ${sol(v)} SOL`} aria-label={`${c.name}, ${sol(v)} SOL`}
                  style={{ flexGrow: v / worth, backgroundImage: c.image ? `url("${c.image}")` : undefined }}
                />
              ))}
            </>
          )}
        </div>
        <dl className="db-parts">
          <div><dt>SOL in your wallet</dt><dd>{sol(balance)}<small>{share(balance ?? 0)}</small></dd></div>
          <div><dt>{assets ? `${ready.length} ${ready.length === 1 ? 'card' : 'cards'}` : 'Cards'}</dt><dd>{assets ? sol(cardsValue) : '…'}<small>{share(cardsValue)}</small></dd></div>
          <div><dt>Coins you hold</dt><dd>{coins ? sol(coinValue) : '…'}<small>{share(coinValue)}</small></dd></div>
          <div><dt>Cards you’re selling</dt><dd>{listed ?? '…'}</dd></div>
        </dl>
        <p className="db-note">
          Cards count at what a house print of the same rarity costs, coins at their current price.
          {devnet && <> This is test SOL on Solana devnet. You can <a href="https://faucet.solana.com" target="_blank" rel="noopener noreferrer">get more for free</a>.</>}
        </p>
      </section>

      <section className="db-sec">
        <header><h2>Your team</h2><Link href="/team">{team.length ? 'Edit team' : 'Build your team'}</Link></header>
        <ol className="db-team">
          {Array.from({ length: 6 }, (_, i) => {
            const c = team[i];
            if (!assets) return <li key={i}><span className="scan-none skeleton" aria-hidden /></li>;
            if (!c) return <li key={i}><Link href={ready.length ? '/team' : '/market'}><span className="db-slot">{ready.length > team.length ? 'Add a card' : 'Get a card'}</span></Link></li>;
            const t = cardTitle(c.cardName, c.set);
            return (
              <li key={c.assetId}>
                <Link href={`/collection?card=${c.assetId}`}><Scan url={c.cardImageUrl} alt="" /><b>{t}</b><span>Level {assets.profiles[c.assetId]?.level}</span></Link>
              </li>
            );
          })}
        </ol>
        <div className="db-bench" data-tour="cards">
          {!assets ? <p>{syncing ? 'Reading your wallet…' : 'Loading your cards…'}</p>
            : bench.length === 0 ? <p>{ready.length ? 'Every card you own is in your team.' : <>No cards yet. <Link href="/market">Buy your first one</Link> for 0.01 test SOL.</>}</p> : (
              <>
                <p>Also in your wallet</p>
                <ul>{bench.map((c) => <li key={c.assetId}><Link href={`/collection?card=${c.assetId}`} aria-label={cardTitle(c.cardName, c.set)} title={cardTitle(c.cardName, c.set)}><Scan url={c.cardImageUrl} alt="" /></Link></li>)}</ul>
              </>
            )}
          {ready.length > 0 && <Link href="/collection" className="db-more">See all {ready.length}</Link>}
        </div>
      </section>

      <div className="db-cols">
        <section className="db-sec">
          <header>
            <h2>Activity</h2>
            <a href={`https://solscan.io/account/${pubkey}${devnet ? '?cluster=devnet' : ''}`} target="_blank" rel="noopener noreferrer">All on Solscan</a>
          </header>
          {!act ? <Loading /> : !act.events.length ? (
            <p className="db-empty">Nothing yet. <Link href="/battle">Start a battle</Link> or <Link href="/market">buy a card</Link>.</p>
          ) : (
            <ol className="db-list">
              {act.events.map((e, i) => {
                const pic = e.kind === 'traded' ? cards.find((c) => c.cardName === e.card)?.cardImageUrl : e.image;
                const n = moved(e);
                return (
                  <li key={`${e.at}-${i}`} className="db-item">
                    {isBattle(e) || !pic ? <span className="avatar" aria-hidden>{(isBattle(e) ? who(e) : what(e)).replace('the ', '').slice(0, 1).toUpperCase()}</span> : <Scan url={pic} alt="" />}
                    <span>
                      {e.sig ? <a href={`https://solscan.io/tx/${e.sig}${devnet ? '?cluster=devnet' : ''}`} target="_blank" rel="noopener noreferrer">{what(e)}</a> : <b>{what(e)}</b>}
                      <small>{about(e)}</small>
                    </span>
                    <span>
                      {n !== 0 && <b className={n > 0 ? 'up' : 'down'}>{n > 0 ? '+' : '−'}{sol(Math.abs(n))} SOL</b>}
                      <small><time dateTime={e.at}>{ago(Date.parse(e.at) / 1000)}</time></small>
                    </span>
                  </li>
                );
              })}
            </ol>
          )}
        </section>

        <div className="stack">
          <section className="db-sec">
            <header><h2>Coins you hold</h2><Link href="/portfolio">Open</Link></header>
            <CoinRows coins={coins?.holdings} empty={<>None yet. <Link href="/markets">See what’s trading</Link>.</>} held />
          </section>
          <section className="db-sec">
            <header><h2>Coins you launched</h2>{!!coins?.created.length && <Link href="/launch">Launch another</Link>}</header>
            <CoinRows coins={coins?.created} empty={<>None yet. <Link href="/launch">Launch one</Link>: its fees buy the card you pick.</>} />
          </section>
          <p className="muted">New here? <button type="button" className="link-btn" onClick={() => { window.scrollTo(0, 0); setTour(true); }}>Take the tour</button></p>
        </div>
      </div>
    </div>
  );
}

const Loading = () => <ol className="db-list" aria-hidden>{[0, 1, 2].map((i) => <li key={i} className="db-item"><span className="avatar" /><span className="skeleton" style={{ height: 18, width: '60%', borderRadius: 6 }} /><span /></li>)}</ol>;

function CoinRows({ coins, empty, held = false }: { coins?: Coin[]; empty: React.ReactNode; held?: boolean }) {
  if (!coins) return <Loading />;
  if (!coins.length) return <p className="db-empty">{empty}</p>;
  return (
    <ul className="db-list">
      {coins.map((c) => {
        const pct = change(c.spark);
        const up = pct == null || pct >= 0;
        return (
          <li key={c.mint}>
            <Link href={`/token/${c.mint}`} className="db-item db-coin">
              {c.image ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={c.image} alt="" width={40} height={40} loading="lazy" />
              ) : <span className="avatar" aria-hidden>{c.symbol.slice(0, 1)}</span>}
              <span><b>{c.name}</b><small>{held ? `${(c.uiAmount ?? 0).toLocaleString(undefined, { maximumFractionDigits: 0 })} ${c.symbol}` : c.symbol}</small></span>
              <Sparkline data={c.spark} width={92} height={32} positive={up} />
              <span>
                <b>{held ? sol((c.uiAmount ?? 0) * (c.priceQuote ?? 0)) : sol(c.marketCapQuote, 2)} SOL</b>
                {pct != null ? <small className={up ? 'up' : 'down'}>{up ? '+' : ''}{pct.toFixed(1)}%</small> : <small>{held ? '' : 'market cap'}</small>}
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
