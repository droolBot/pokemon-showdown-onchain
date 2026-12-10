'use client';

import Link from 'next/link';
import { useEffect, useState, type ReactNode } from 'react';
import { Icon } from '@/components/Icon';
import type { Pulse } from '@/app/api/pulse/route';
import { cardImage } from './cards';

/**
 * The landing header (after marketrare.com's promo hero + the TCG 30th Celebration header):
 *  - a live strip: real counts from /api/pulse, the latest sale, and a card search;
 *  - the brand emblem and a hero that rotates through what you can do here. Each slide is one
 *    promise, one sentence of proof and a prop where real cards act it out. "Connect & play"
 *    never rotates away. Rotation crossfades, pauses on hover/focus, has a pause button, and
 *    is off on phones and with reduced motion (tabs still switch slides);
 *  - a proof row of guarantees, then a gold foil rule.
 */

const LITE = '(max-width: 760px), (prefers-reduced-motion: reduce)'; // keep in step with landing.css

type Slide = { key: string; tab: string; h: string; p: string; cta: { label: string; href: string; icon: string } };

const slidesFor = (devnet: boolean): Slide[] => [
  {
    key: 'battle', tab: 'Battle', h: 'Win the battle. Win the card.',
    p: 'Stake SOL or a card on a 6v6 Showdown battle. Escrow holds both stakes and pays the winner when the battle ends.',
    cta: { label: 'Start a battle', href: '/battle', icon: 'sword' },
  },
  {
    key: 'collect', tab: 'Collect', h: 'Real cards, owned on Solana.',
    p: 'Every card is a physical card kept in a vault. The cNFT in your wallet is your claim on it, and it battles for your team.',
    cta: { label: 'See your collection', href: '/collection', icon: 'cards' },
  },
  devnet
    ? {
        key: 'market', tab: 'Market', h: 'Buy any Pokémon card.',
        p: 'Search 17,000+ cards and buy a fresh print or another player’s copy. Sell yours and keep 98%.',
        cta: { label: 'Open the market', href: '/market', icon: 'swap' },
      }
    : {
        key: 'market', tab: 'Market', h: 'See what every card is worth.',
        p: 'Browse the supported collections with live prices, and buy where each card actually trades.',
        cta: { label: 'Open the market', href: '/market', icon: 'swap' },
      },
  {
    key: 'launch', tab: 'Launch', h: 'Launch a coin that buys real cards.',
    p: 'Name a Pokémon coin and pick a card. Half of its trading fees fill a reserve that buys that card, and anyone can check it.',
    cta: { label: 'Launch a coin', href: '/launch', icon: 'spark' },
  },
];

const PROOF = [
  { icon: 'vault', h: 'Real cards in a vault', p: 'Every card is a physical card. Your cNFT is the claim on it.' },
  { icon: 'lock', h: 'Escrow pays the winner', p: 'Stakes are held during the battle and paid out when it ends.' },
  { icon: 'team', h: 'Same card, same fighter', p: 'A card always battles as the same Pokémon. The server sets it, not the player.' },
  { icon: 'shield', h: 'You approve every step', p: 'Your wallet signs each transaction.', link: { label: 'See what it signs', href: '/security' } },
];

const HINTS = ['charizard', 'pikachu ex', 'umbreon vmax', 'mew ex', 'rayquaza'];
const sol = (lamports: number) => `${+(lamports / 1e9).toFixed(3)} SOL`;

const Card = ({ id, className = '' }: { id: string; className?: string }) => (
  <span className={`jp-pc ${className}`}>
    {/* eslint-disable-next-line @next/next/no-img-element */}
    <img src={cardImage(id, 480)} alt="" width={480} height={670} decoding="async" />
  </span>
);

/** Poké Ball, used as the first O of SHOWDOWN. */
const Ball = () => (
  <svg className="jp-ball" viewBox="0 0 100 100" aria-hidden>
    <path d="M7 50a43 43 0 0 1 86 0z" fill="var(--shu)" />
    <path d="M7 50a43 43 0 0 0 86 0z" fill="var(--kami)" />
    <path d="M24 30a32 32 0 0 1 18-12" fill="none" stroke="#fff" strokeOpacity=".7" strokeWidth="6" strokeLinecap="round" />
    <circle cx="50" cy="50" r="43" fill="none" stroke="var(--sumi)" strokeWidth="8" />
    <path d="M7 50h86" stroke="var(--sumi)" strokeWidth="8" />
    <circle cx="50" cy="50" r="13" fill="var(--kami)" stroke="var(--sumi)" strokeWidth="7" />
  </svg>
);

// each slide's prop: real cards acting the promise out (CSS animates it while the slide is on)
const ART: Record<string, ReactNode> = {
  battle: (
    <>
      <Card id="base1-4" className="b1" />
      <Card id="base1-2" className="b2" />
      <span className="jp-stamp vs">VS</span>
      <span className="jp-chip k1"><Icon name="lock" size={15} /> 1 SOL held in escrow</span>
      <span className="jp-stamp win">WIN</span>
    </>
  ),
  collect: (
    <>
      <div className="jp-slab">
        <span className="jp-slab-l"><b>Pikachu ex</b><i>2024 Surging Sparks #238</i></span>
        <Card id="sv8-238" />
      </div>
      <span className="jp-stamp seal">IN THE<br />VAULT</span>
      <span className="jp-chip k1"><Icon name="wallet" size={15} /> cNFT in your wallet</span>
      <span className="jp-chip k2"><Icon name="sword" size={15} /> Battles as Pikachu</span>
    </>
  ),
  market: (
    <>
      <span className="jp-fsearch"><Icon name="search" size={16} /><span>charizard ex</span></span>
      <figure className="jp-lot m1"><Card id="base1-10" /><figcaption>0.06 SOL</figcaption></figure>
      <figure className="jp-lot m3"><Card id="swsh12-186" /><figcaption>0.15 SOL</figcaption></figure>
      <figure className="jp-lot m2"><Card id="sv3pt5-199" /><figcaption>0.30 SOL</figcaption></figure>
      <span className="jp-stamp sold">SOLD</span>
    </>
  ),
  // coin → its card reserve fills from trading fees → the reserve buys the card
  launch: (
    <>
      <span className="jp-coin"><b>$CHAR</b></span>
      <div className="jp-meter">
        <span>Card reserve</span>
        <i />
        <span>Half of the trading fees</span>
      </div>
      <Card id="sv3pt5-199" className="l1" />
      <span className="jp-stamp bought">BOUGHT</span>
    </>
  ),
};

/** Card search with Market Rare's typed-out example queries in the placeholder. */
function LiveSearch() {
  const [ph, setPh] = useState('Search 17,000+ cards');
  useEffect(() => {
    if (window.matchMedia(LITE).matches) return;
    let i = 0;
    let n = 0;
    let dir = 1;
    let t = 0;
    const step = () => {
      const w = HINTS[i]!;
      n += dir;
      setPh(n ? `Try “${w.slice(0, n)}”` : 'Search 17,000+ cards');
      let wait = dir > 0 ? 95 : 40;
      if (n >= w.length) { dir = -1; wait = 1700; }
      else if (n <= 0) { dir = 1; i = (i + 1) % HINTS.length; wait = 350; }
      t = window.setTimeout(step, wait);
    };
    t = window.setTimeout(step, 1500);
    return () => window.clearTimeout(t);
  }, []);
  return (
    <form className="jp-live-search" action="/pokedex#search" role="search">
      <Icon name="search" size={15} />
      <input name="q" type="search" placeholder={ph} aria-label="Search 17,000+ Pokémon cards" maxLength={60} />
      <button type="submit">Search</button>
    </form>
  );
}

export function PromoHero({ net }: { net: string }) {
  const devnet = net === 'DEVNET';
  const slides = slidesFor(devnet);
  const [on, setOn] = useState(0);
  const [paused, setPaused] = useState(false);
  const [pulse, setPulse] = useState<Pulse | null>(null);
  const go = (i: number) => setOn((i + slides.length) % slides.length);
  const cta = slides[on]!.cta;

  useEffect(() => {
    let alive = true;
    const load = () =>
      fetch('/api/pulse')
        .then((r) => (r.ok ? (r.json() as Promise<Pulse>) : null))
        .then((p) => { if (alive && p) setPulse(p); })
        .catch(() => {});
    load();
    const t = window.setInterval(load, 60_000);
    return () => { alive = false; window.clearInterval(t); };
  }, []);

  // ponytail: tiny counts are hidden rather than shown as weak proof; nothing is ever padded
  const stats = pulse
    ? ([
        [devnet ? pulse.vault : 0, 'cards in the vault'], // the vault + listings are the devnet market
        [devnet ? pulse.listings : 0, 'player listings'],
        [pulse.battles, 'battles fought'],
        [pulse.trainers, 'trainers'],
      ] as [number, string][]).filter(([n]) => n >= 10)
    : [];
  const sale = devnet && pulse?.lastSale && Date.now() - Date.parse(pulse.lastSale.at) < 3 * 864e5 ? pulse.lastSale : null;

  return (
    <header className="jp-top">
      {/* ---- live strip ---- */}
      <div className="jp-live">
        <span className="jp-live-tag"><i aria-hidden /> Live on Solana {devnet ? 'devnet' : 'mainnet'}</span>
        {stats.length > 0 && (
          <ul className="jp-live-stats">
            {stats.map(([n, label]) => <li key={label}><b>{n.toLocaleString('en-US')}</b> {label}</li>)}
          </ul>
        )}
        {sale && <span className="jp-live-sale">Just sold: <b>{sale.name}</b> for {sol(sale.lamports)}</span>}
        <LiveSearch />
      </div>

      {/* ---- promo hero ---- */}
      <section
        className={`jp-promo${paused ? ' is-paused' : ''}`}
        aria-roledescription="carousel"
        aria-label="What you can do"
      >
        <div className="jp-promo-main">
          <h1 className="jp-emblem" aria-label="Pokémon Showdown Onchain">
            <span className="jp-emblem-top" aria-hidden>POKÉMON</span>
            <span className="jp-emblem-word" aria-hidden>SH<Ball />WDOWN</span>
            <span className="jp-emblem-tag" aria-hidden>ONCHAIN</span>
          </h1>
          <div className="jp-copy-stack">
            {slides.map((s, i) => (
              <div
                key={s.key}
                className={`jp-copy${i === on ? ' is-on' : ''}`}
                role="group"
                aria-roledescription="slide"
                aria-label={`${i + 1} of ${slides.length}: ${s.tab}`}
                aria-hidden={i !== on}
              >
                <h2>{s.h}</h2>
                <p>{s.p}</p>
              </div>
            ))}
          </div>
          <div className="jp-promo-cta">
            <Link href="/login" className="jp-btn is-shu"><Icon name="bolt" size={16} /> Connect &amp; play</Link>
            <Link href={cta.href} className="jp-btn"><Icon name={cta.icon} size={16} /> {cta.label}</Link>
          </div>
        </div>

        <div className="jp-art-stack" aria-hidden>
          {slides.map((s, i) => (
            <div key={s.key} className={`jp-art a-${s.key}${i === on ? ' is-on' : ''}`}>{ART[s.key]}</div>
          ))}
        </div>

        <div className="jp-promo-nav">
          <div className="jp-tabs" role="group" aria-label="Choose a slide">
            {slides.map((s, i) => (
              <button
                key={s.key}
                type="button"
                className={`jp-tab${i === on ? ' is-on' : ''}`}
                aria-pressed={i === on}
                onClick={() => go(i)}
              >
                <span><Icon name={s.cta.icon} size={15} /> {s.tab}</span>
                {/* the progress fill is the timer: when its animation ends, the next slide comes up */}
                <i aria-hidden onAnimationEnd={i === on ? () => go(on + 1) : undefined} />
              </button>
            ))}
          </div>
          <div className="jp-promo-ctrl">
            <button type="button" onClick={() => go(on - 1)} aria-label="Previous slide"><Icon name="chevronLeft" size={18} /></button>
            <button type="button" onClick={() => setPaused((p) => !p)} aria-label={paused ? 'Play slides' : 'Pause slides'}>
              <Icon name={paused ? 'play' : 'pause'} size={16} />
            </button>
            <button type="button" onClick={() => go(on + 1)} aria-label="Next slide"><Icon name="chevronRight" size={18} /></button>
          </div>
        </div>
      </section>

      {/* ---- proof row ---- */}
      <ul className="jp-proof">
        {PROOF.map((x) => (
          <li key={x.h}>
            <Icon name={x.icon} size={24} />
            <div>
              <b>{x.h}</b>
              <span>
                {x.p}
                {x.link && <> <Link href={x.link.href}>{x.link.label}</Link></>}
              </span>
            </div>
          </li>
        ))}
      </ul>
      <div className="jp-foil" aria-hidden />
    </header>
  );
}
