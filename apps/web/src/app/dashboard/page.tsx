'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useConnection } from '@solana/wallet-adapter-react';
import { LAMPORTS_PER_SOL, PublicKey } from '@solana/web3.js';
import { Check, Copy } from 'lucide-react';
import { useNetwork, useSession } from '@/components/Providers';
import { Tour, type TourStep } from '@/components/Tour';
import { useAppData } from '@/components/AppDataProvider';
import { Sparkline } from '@/components/Sparkline';
import { trainerSprite } from '@/components/battle/VsOverlay';
import { monSprite } from '@/lib/battle';
import { apiClient, type Account } from '@/lib/api';
import type { ActivityEvent, BattleRecord } from '@battler/repositories';
import { printPriceLamports } from '@/lib/market/devnetOffers';
import { SignInGate } from '@/components/ui';
import './dashboard.css';

const TOUR_KEY = 'battler_tour_v1';
/** The first-visit tour, in the order a new trainer needs it. Pairs like "desktop, phone" light whichever is on screen. */
const TOUR: TourStep[] = [
  { title: 'Welcome, trainer', text: 'A quick look at how everything works. Tap anywhere to move on, or press Esc to skip.' },
  { sel: '.db-trainer-id', title: 'Your trainer card', text: 'Your name, wallet address and battle record. Tap the address to copy it.' },
  { sel: '.db-money', video: 'faucet', title: 'Your wallet', text: 'Your test SOL, coins and cards added up. Out of SOL? The faucet link here gets you more, free.' },
  { sel: '.db-party', video: 'team', title: 'Your party', text: 'The six cards you take into battle. Build it from the cards you own.' },
  { sel: '[data-tour="cards"]', title: 'Your cards', text: 'Every Pokémon card in your wallet. Each one fights as that Pokémon.' },
  { sel: '.db-actions a[href="/market"]', video: 'buy', title: 'The market', text: 'Buy any Pokémon card with test SOL, or sell yours to other players. Every buy shows an on-chain receipt.' },
  { sel: '.db-actions a[href="/battle"]', video: 'battle', title: 'Battle', text: '6v6 against another trainer. Stake test SOL or a card: escrow holds both and pays the winner.' },
  { sel: '[data-tour="launches"]', title: 'Launch a coin', text: 'Start a Pokémon-themed coin. Its trading fees buy the card you pick and keep it on show.' },
  { sel: '.nv-links, .bottom-nav', title: 'Everything else', text: 'Team, friends, the Pokédex, the launchpad and the docs live here. On a phone, tap More.' },
  { sel: '.nv-me, .nv-mobile-me', title: 'Your account', text: 'Settings and sign out. Replay this tour any time from your trainer card.' },
];

/**
 * Where you land after signing in: who you are (a trainer card with your party), your money,
 * your cards, the coins you hold and launched, and a way into every part of the app.
 */

type Coin = {
  mint: string; name: string; symbol: string; image: string;
  priceQuote: number | null; marketCapQuote: number | null; curveProgress: number | null;
  spark: number[]; uiAmount?: number;
};

const sol = (n: number | null | undefined, digits = 4) =>
  n == null ? '—' : n.toLocaleString(undefined, { maximumFractionDigits: n < 1 ? digits : 2 });
const short = (k: string) => `${k.slice(0, 4)}…${k.slice(-4)}`;
/** a Showdown species id ("pikachu") as a name */
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const ago = (sec: number | null | undefined) => {
  if (!sec) return 'pending';
  const m = Math.max(0, Math.round((Date.now() / 1000 - sec) / 60));
  return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} d ago`;
};
const change = (spark: number[]) =>
  spark.length > 1 && spark[0] ? ((spark[spark.length - 1]! - spark[0]) / spark[0]) * 100 : null;

const who = (e: ActivityEvent) => (e.otherName ? `@${e.otherName}` : e.other === 'BOT' ? 'the bot' : e.other ? short(e.other) : 'a trainer');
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
  e.kind === 'bought' ? (e.other ? `From ${who(e)}` : 'House print')
  : e.kind === 'sold' ? `To ${who(e)}`
  : e.kind === 'traded' ? `Wonder Trade for your ${e.name ?? 'card'}`
  : e.lamports ? `Staked ${sol(e.lamports / LAMPORTS_PER_SOL)} SOL each` : e.card ? `${e.card} at stake` : 'No stake';

const EVERYTHING = [
  { h: 'Play', links: [['/battle', 'Battle for SOL or a card'], ['/battle', 'Wonder Trade a card'], ['/team', 'Edit your team'], ['/friends', 'Friends and challenges']] },
  { h: 'Cards', links: [['/collection', 'Your collection'], ['/market', 'Buy and sell cards'], ['/pokedex', 'Search the Pokédex'], ['/add-card', 'Preview a card']] },
  { h: 'Launchpad', links: [['/markets', 'Browse launches'], ['/launch', 'Launch a coin'], ['/portfolio', 'Your coins'], ['/stats', 'Pad stats']] },
  { h: 'Help', links: [['/docs', 'Docs'], ['/docs/quickstart', 'Quickstart'], ['/docs/safety/what-you-sign', 'What you sign'], ['/settings', 'Settings']] },
] as const;

export default function DashboardPage() {
  const { signedIn, pubkey } = useSession();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  if (!mounted) return <div className="db" aria-busy="true" />;
  if (!signedIn || !pubkey) {
    return (
      <SignInGate title="Your dashboard" text="Sign in to see your cards, your SOL, the coins you hold and everything you can do." />
    );
  }
  return <Dashboard pubkey={pubkey} />;
}

function Dashboard({ pubkey }: { pubkey: string }) {
  const { connection } = useConnection();
  const network = useNetwork();
  const { assets, teamIds, syncing } = useAppData();
  const router = useRouter();
  const [profile, setProfile] = useState<{ username: string | null; rating: number; account: Account | null } | null>(null);
  const [balance, setBalance] = useState<number | null>(null);
  const [coins, setCoins] = useState<{ holdings: Coin[]; created: Coin[] } | null>(null);
  const [listed, setListed] = useState<number | null>(null);
  const [copied, setCopied] = useState(false);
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
    }).catch(() => {});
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
  const party = teamIds.map((id) => assets?.profiles[id]).filter(Boolean);
  const coinValue = useMemo(
    () => (coins?.holdings ?? []).reduce((s, c) => s + (c.uiAmount ?? 0) * (c.priceQuote ?? 0), 0),
    [coins],
  );
  // valuation basis, stated on the page: cards at their house-print price (by rarity), coins at their current price
  const cardsValue = ready.reduce((s, c) => s + printPriceLamports(c.rarity), 0) / LAMPORTS_PER_SOL;
  const worth = balance == null ? null : balance + coinValue + cardsValue;
  const parts = worth ? [balance ?? 0, coinValue, cardsValue].map((v) => (v / worth) * 100) : [0, 0, 0];
  const trainer = trainerSprite(pubkey);
  const account = profile?.account ?? null;
  const name = account?.displayName ?? profile?.username ?? 'Trainer';

  const copy = () => {
    void navigator.clipboard.writeText(pubkey).then(() => { setCopied(true); window.setTimeout(() => setCopied(false), 1400); });
  };

  return (
    <div className="db">
      <Tour steps={TOUR} open={tour} onClose={endTour} />
      <section className="db-top">
        {/* the trainer card: who you are and the party you fight with */}
        <div className="db-trainer">
          {trainer && (
            // eslint-disable-next-line @next/next/no-img-element
            <img className="db-trainer-sprite" src={trainer} alt="" width={96} height={96} />
          )}
          <div className="db-trainer-id">
            <p className="db-kicker">Trainer card</p>
            <h1>{name}</h1>
            <div className="db-facts">
              <button type="button" className="db-addr" onClick={copy} title="Copy wallet address">
                {short(pubkey)} {copied ? <Check size={14} aria-label="Copied" /> : <Copy size={14} aria-hidden />}
              </button>
              <span className="db-net">{devnet ? 'Solana devnet' : 'Solana mainnet'}</span>
              {account?.displayName && profile?.username && <span>@{profile.username}</span>}
              {profile && !profile.username && <Link href="/friends">Claim a username</Link>}
              {account?.email && <span title="Battle results and payout receipts go here">{account.email}</span>}
              <button type="button" className="link-btn" onClick={() => setTour(true)}>Take the tour</button>
              {account && <span>Since {new Date(account.createdAt).toLocaleDateString(undefined, { month: 'short', year: 'numeric' })}</span>}
            </div>
            <dl className="db-record">
              <div><dt>Rating</dt><dd>{profile ? profile.rating : '…'}</dd></div>
              <div><dt>Won</dt><dd>{act ? (act.record?.won ?? '—') : '…'}</dd></div>
              <div><dt>Lost</dt><dd>{act ? (act.record?.lost ?? '—') : '…'}</dd></div>
              {!!act?.record?.tied && <div><dt>Tied</dt><dd>{act.record.tied}</dd></div>}
            </dl>
          </div>
          <div className="db-party">
            <p className="db-kicker">Party <span>{party.length}/6</span></p>
            <ol>
              {Array.from({ length: 6 }, (_, i) => {
                const p = party[i];
                const src = p ? monSprite(p.species, true) : '';
                return (
                  <li key={i} className={p ? undefined : 'is-empty'} title={p ? `${cap(p.species)} Lv ${p.level}` : 'Empty slot'}>
                    {src && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={src} alt={p!.species} loading="lazy" />
                    )}
                  </li>
                );
              })}
            </ol>
            <Link href="/team" className="db-more">{party.length ? 'Edit team' : 'Build your team'}</Link>
          </div>
        </div>

        <div className="db-money">
          <p className="db-kicker">Net worth</p>
          <p className="db-sol"><b>{sol(worth)}</b> SOL</p>
          <div className="db-mix" aria-hidden>
            <i style={{ width: `${parts[0]}%` }} /><i style={{ width: `${parts[1]}%` }} /><i style={{ width: `${parts[2]}%` }} />
          </div>
          <dl>
            <div><dt><span className="db-dot is-sol" />SOL in your wallet</dt><dd>{sol(balance)} SOL</dd></div>
            <div><dt><span className="db-dot is-coin" />Coins you hold</dt><dd>{coins ? `${sol(coinValue)} SOL` : '…'}</dd></div>
            <div><dt><span className="db-dot is-card" />{assets ? ready.length : '…'} cards</dt><dd>{sol(cardsValue)} SOL</dd></div>
            <div><dt>Listed on the market</dt><dd>{listed ?? '…'}</dd></div>
          </dl>
          <p className="db-note">
            Cards are valued at their house-print price, coins at their current price.
            {devnet && <> Test SOL: <a href="https://faucet.solana.com" target="_blank" rel="noopener noreferrer">get more</a>.</>}
          </p>
          <div className="db-actions">
            <Link href="/battle" className="btn accent">Battle</Link>
            <Link href="/market" className="btn secondary">Market</Link>
          </div>
        </div>
      </section>

      <section className="db-sec" data-tour="cards">
        <header>
          <h2>Your cards</h2>
          <span>{assets ? `${ready.length} battle-ready of ${cards.length}` : syncing ? 'Reading your wallet…' : ''}</span>
          <Link href="/collection" className="db-more">Open collection</Link>
        </header>
        {assets && ready.length === 0 ? (
          <p className="db-empty">No battle-ready cards yet. <Link href="/market">Buy your first card</Link> for 0.01 test SOL.</p>
        ) : (
          <div className="db-cards">
            {(assets ? ready.slice(0, 8) : Array.from({ length: 6 }, () => null)).map((c, i) =>
              c ? (
                <Link key={c.assetId} href="/collection" className="db-card" title={c.cardName}>
                  {c.cardImageUrl && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={c.cardImageUrl} alt={c.cardName} loading="lazy" />
                  )}
                  <span>{cap(assets?.profiles[c.assetId]?.species ?? '')} Lv {assets?.profiles[c.assetId]?.level}</span>
                </Link>
              ) : <span key={i} className="db-card is-loading" />,
            )}
          </div>
        )}
      </section>

      <section className="db-sec">
        <header>
          <h2>Coins you hold</h2>
          <span>{coins ? `${coins.holdings.length} ${coins.holdings.length === 1 ? 'coin' : 'coins'}` : ''}</span>
          <Link href="/portfolio" className="db-more">Your coins</Link>
        </header>
        <CoinRows coins={coins?.holdings} empty={<>You don&apos;t hold any coins yet. <Link href="/markets">Browse launches</Link>.</>} held />
      </section>

      <section className="db-sec" data-tour="launches">
        <header>
          <h2>Your launches</h2>
          <span>{coins ? `${coins.created.length} launched` : ''}</span>
          <Link href="/launch" className="db-more">Launch a coin</Link>
        </header>
        <CoinRows coins={coins?.created} empty={<>You haven&apos;t launched a coin. <Link href="/launch">Launch one</Link>: its fees buy the card you pick.</>} />
      </section>

      <section className="db-sec">
        <header>
          <h2>Recent activity</h2>
          <span>Your battles, card buys and sales, and Wonder Trades</span>
          <a href={`https://solscan.io/account/${pubkey}${devnet ? '?cluster=devnet' : ''}`} target="_blank" rel="noopener noreferrer" className="db-more">All on Solscan</a>
        </header>
        {!act ? (
          <div className="db-rows"><span className="db-row is-loading" /></div>
        ) : !act.events.length ? (
          <p className="db-empty">Nothing yet. <Link href="/battle">Start a battle</Link> or <Link href="/market">buy a card</Link>.</p>
        ) : (
          <ol className="db-act">
            {act.events.map((e, i) => {
              const pic = isBattle(e) ? trainerSprite(e.other)
                : e.kind === 'traded' ? cards.find((c) => c.cardName === e.card)?.cardImageUrl
                : e.image && `/api/cardimg?w=480&u=${encodeURIComponent(e.image)}`;
              return (
                <li key={`${e.at}-${i}`}>
                  <span className={`db-act-pic ${isBattle(e) ? 'is-sprite' : ''}`}>
                    {pic && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={pic} alt="" loading="lazy" />
                    )}
                  </span>
                  <span className="db-act-what">
                    {e.sig
                      ? <a href={`https://solscan.io/tx/${e.sig}${devnet ? '?cluster=devnet' : ''}`} target="_blank" rel="noopener noreferrer">{what(e)}</a>
                      : <b>{what(e)}</b>}
                    <small>{about(e)}</small>
                  </span>
                  <span className="db-act-sol">{!isBattle(e) && e.lamports ? `${sol(e.lamports / LAMPORTS_PER_SOL)} SOL` : ''}</span>
                  <time dateTime={e.at}>{ago(Date.parse(e.at) / 1000)}</time>
                </li>
              );
            })}
          </ol>
        )}
      </section>

      <section className="db-sec">
        <header><h2>Everything you can do</h2></header>
        <div className="db-all">
          {EVERYTHING.map((g) => (
            <div key={g.h}>
              <p className="db-kicker">{g.h}</p>
              {g.links.map(([href, label]) => <Link key={label} href={href}>{label}</Link>)}
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

function CoinRows({ coins, empty, held = false }: { coins?: Coin[]; empty: React.ReactNode; held?: boolean }) {
  if (!coins) return <div className="db-rows"><span className="db-row is-loading" /><span className="db-row is-loading" /></div>;
  if (!coins.length) return <p className="db-empty">{empty}</p>;
  return (
    <div className="db-rows">
      {coins.map((c) => {
        const pct = change(c.spark);
        const up = pct == null || pct >= 0;
        return (
          <Link key={c.mint} href={`/token/${c.mint}`} className="db-row">
            {c.image ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={c.image} alt="" width={36} height={36} loading="lazy" />
            ) : <span className="db-coin-ph" aria-hidden>{c.symbol.slice(0, 1)}</span>}
            <span className="db-row-name"><b>{c.name}</b><small>{c.symbol}</small></span>
            {held ? (
              <span className="db-row-num"><b>{sol((c.uiAmount ?? 0) * (c.priceQuote ?? 0))} SOL</b><small>{(c.uiAmount ?? 0).toLocaleString(undefined, { maximumFractionDigits: 0 })} {c.symbol}</small></span>
            ) : (
              <span className="db-row-num"><b>{sol(c.marketCapQuote, 2)} SOL</b><small>market cap{c.curveProgress == null ? '' : `, ${Math.round(c.curveProgress * 100)}% of curve`}</small></span>
            )}
            <Sparkline data={c.spark} width={120} height={36} positive={up} />
            <span className={`db-row-pct ${up ? 'is-up' : 'is-down'}`}>{pct == null ? '—' : `${up ? '+' : ''}${pct.toFixed(1)}%`}</span>
          </Link>
        );
      })}
    </div>
  );
}
