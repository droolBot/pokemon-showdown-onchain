'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { useMotionValueEvent, useReducedMotion, useScroll, useSpring } from 'framer-motion';
import { Icon } from '@/components/Icon';
import { clientConfig } from '@/lib/clientConfig';
import { Halftone, PixelBall, PixelStar } from './fx';

/** Real, officially printed cards (data from api.pokemontcg.io). */
export const SHOW_CARDS = [
  { id: 'base1-4', name: 'Charizard', species: 'charizard', set: 'Base Set', year: 1999, no: '4/102', rarity: 'Rare Holo', artist: 'Mitsuhiro Arita', type: 'Fire', hp: 120 },
  { id: 'sv8-238', name: 'Pikachu ex', species: 'pikachu', set: 'Surging Sparks', year: 2024, no: '238/191', rarity: 'Special Illustration Rare', type: 'Lightning', hp: 200 },
  { id: 'base1-2', name: 'Blastoise', species: 'blastoise', set: 'Base Set', year: 1999, no: '2/102', rarity: 'Rare Holo', artist: 'Ken Sugimori', type: 'Water', hp: 100 },
  { id: 'sv3pt5-205', name: 'Mew ex', species: 'mew', set: 'Scarlet & Violet 151', year: 2023, no: '205/165', rarity: 'Hyper Rare', artist: 'aky CG Works', type: 'Psychic', hp: 180 },
  { id: 'swsh7-215', name: 'Umbreon VMAX', species: 'umbreon', set: 'Evolving Skies', year: 2021, no: '215/203', rarity: 'Secret Rare', artist: 'Keiichiro Ito', type: 'Darkness', hp: 310 },
  { id: 'base1-15', name: 'Venusaur', species: 'venusaur', set: 'Base Set', year: 1999, no: '15/102', rarity: 'Rare Holo', artist: 'Mitsuhiro Arita', type: 'Grass', hp: 100 },
  { id: 'sv3pt5-199', name: 'Charizard ex', species: 'charizard', set: 'Scarlet & Violet 151', year: 2023, no: '199/165', rarity: 'Special Illustration Rare', artist: 'miki kudo', type: 'Fire', hp: 330 },
  { id: 'base1-10', name: 'Mewtwo', species: 'mewtwo', set: 'Base Set', year: 1999, no: '10/102', rarity: 'Rare Holo', artist: 'Ken Sugimori', type: 'Psychic', hp: 60 },
  { id: 'swsh7-218', name: 'Rayquaza VMAX', species: 'rayquaza', set: 'Evolving Skies', year: 2021, no: '218/203', rarity: 'Secret Rare', artist: 'Anesaki Dynamic', type: 'Dragon', hp: 320 },
  { id: 'swsh12-186', name: 'Lugia V', species: 'lugia', set: 'Silver Tempest', year: 2022, no: '186/195', rarity: 'Ultra Rare', artist: 'kawayoo', type: 'Colorless', hp: 220 },
] as const;
type ShowCard = (typeof SHOW_CARDS)[number];

const TYPE_COLOR: Record<string, string> = {
  Fire: '#e8472b', Lightning: '#e6a32c', Water: '#2f6fd6', Psychic: '#8a4fc9',
  Darkness: '#3d3654', Grass: '#3e7d3a', Dragon: '#b8901f', Colorless: '#8d8577',
};

const CHAPTERS = [
  { h: 'Real cards', p: 'Phygitals cards are real cards kept in a vault. The cNFT in your Solana wallet is your claim on one.' },
  { h: 'Card → fighter', p: 'We read the card on-chain and turn it into a battle-ready Pokémon. Same card, same fighter, every time.' },
  { h: 'Stake & battle', p: '6v6 Showdown battles against real trainers. Wager SOL, or put the card itself on the line.' },
  { h: 'Back a coin', p: 'Launch a Pokémon coin. Half its fees buy real cards into a reserve the coin page shows.' },
] as const;

export const cardImage = (c: { id: string }, w = 720) => {
  const cut = c.id.lastIndexOf('-');
  const url = `https://images.pokemontcg.io/${c.id.slice(0, cut)}/${c.id.slice(cut + 1)}_hires.png`;
  return `/api/cardimg?w=${w}&u=${encodeURIComponent(url)}`;
};

const N = SHOW_CARDS.length;
const INTRO = 0.07; // share of the scroll spent moving the card from the hero to centre stage
const END = 0.96;
const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

/**
 * Where everything sits at scroll progress p (0..1). Each card holds still facing
 * front for a while, then makes one full turn; the next card is swapped in while
 * the back faces the viewer, so the change is never seen.
 */
function frame(p: number, still: boolean) {
  const intro = 1 - clamp(p / INTRO);
  const run = clamp((p - INTRO) / (END - INTRO));
  if (still) return { intro, run, turns: 0, index: Math.min(N - 1, Math.floor(run * N)), spin: 0 };
  const s = run * (N - 1);
  const k = Math.min(Math.floor(s), N - 2);
  const e = easeInOut(clamp((s - k - 0.3) / 0.55));
  const turns = k + e;
  return { intro, run, turns, index: Math.min(N - 1, Math.floor(turns + 0.5)), spin: Math.sin(e * Math.PI) };
}

export function CardSpin({ net }: { net: string }) {
  const section = useRef<HTMLElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const card = useRef<HTMLDivElement>(null);
  const still = useReducedMotion() ?? false;
  const [index, setIndex] = useState(0);
  const [chapter, setChapter] = useState(0);

  const { scrollYProgress } = useScroll({ target: section, offset: ['start start', 'end end'] });
  const smooth = useSpring(scrollYProgress, { stiffness: 140, damping: 28, mass: 0.4 });

  const paint = (p: number) => {
    const f = frame(p, still);
    const el = stage.current;
    if (el) {
      const a = (f.turns * 360 * Math.PI) / 180;
      el.style.setProperty('--intro', f.intro.toFixed(4));
      el.style.setProperty('--run', f.run.toFixed(4));
      el.style.setProperty('--spin', f.spin.toFixed(4));
      el.style.setProperty('--hx', `${(50 + Math.sin(a) * 45).toFixed(2)}%`);
      el.style.setProperty('--edge', (0.2 + 0.8 * Math.abs(Math.cos(a))).toFixed(3));
      el.classList.toggle('past', f.intro < 0.35);
    }
    if (card.current) {
      card.current.style.transform =
        `translate3d(0, ${(-f.spin * 18).toFixed(2)}px, 0) rotateZ(${(Math.sin(f.turns * Math.PI) * -6).toFixed(2)}deg) ` +
        `rotateX(${(f.spin * 14).toFixed(2)}deg) rotateY(${(f.turns * 360).toFixed(2)}deg) scale(${(1 + f.spin * 0.07).toFixed(4)})`;
    }
    setIndex((i) => (i === f.index ? i : f.index));
    const ch = Math.min(CHAPTERS.length - 1, Math.floor(f.run * CHAPTERS.length));
    setChapter((c) => (c === ch ? c : ch));
  };

  useMotionValueEvent(still ? scrollYProgress : smooth, 'change', paint);
  // First paint (and after a reload part-way down the page) before any scroll event.
  useEffect(() => paint(scrollYProgress.get()), []); // eslint-disable-line react-hooks/exhaustive-deps

  // Pin the stage right under the sticky nav, whatever height it wraps to.
  useEffect(() => {
    const nav = document.querySelector<HTMLElement>('.nav');
    if (!nav || !section.current) return;
    const ro = new ResizeObserver(() => section.current?.style.setProperty('--ow-nav', `${nav.offsetHeight}px`));
    ro.observe(nav);
    return () => ro.disconnect();
  }, []);

  // Warm every card image once the page is idle so each swap is instant.
  useEffect(() => {
    const t = window.setTimeout(() => SHOW_CARDS.forEach((c) => { new Image().src = cardImage(c); }), 700);
    return () => window.clearTimeout(t);
  }, []);

  const onPointer = (e: React.PointerEvent) => {
    if (e.pointerType !== 'mouse' || !stage.current) return;
    const r = stage.current.getBoundingClientRect();
    stage.current.style.setProperty('--tx', (((e.clientX - r.left) / r.width) * 2 - 1).toFixed(3));
    stage.current.style.setProperty('--ty', (((e.clientY - r.top) / r.height) * 2 - 1).toFixed(3));
  };

  const c: ShowCard = SHOW_CARDS[index]!;
  const type = TYPE_COLOR[c.type] ?? 'var(--ow-red)';
  const word = c.name.split(' ')[0]!.toUpperCase();

  return (
    <section ref={section} className="ow-spin" style={{ height: `${100 + (N - 1) * 58}vh` }}>
      <div
        ref={stage}
        className={`ow-spin-stage${still ? ' still' : ''}`}
        style={{ '--type': type } as React.CSSProperties}
        onPointerMove={onPointer}
        onPointerLeave={() => { stage.current?.style.setProperty('--tx', '0'); stage.current?.style.setProperty('--ty', '0'); }}
      >
        <span className="ow-spin-scan" aria-hidden />

        {/* editorial HUD */}
        <div className="ow-hud ow-hud-tl"><span>Field manual</span><span>Issue № 42</span></div>
        <div className="ow-hud ow-hud-tr">
          <span>{net}</span>
          <span>Card {String(index + 1).padStart(2, '0')} / {String(N).padStart(2, '0')}</span>
        </div>

        {/* giant halftone name behind the card */}
        <div className="ow-spin-word" aria-hidden>
          <span key={word}>{word}</span>
        </div>

        {/* hero copy: visible at the top, fades as the card takes the stage */}
        <div className="ow-spin-hero">
          <p className="ow-eyebrow">
            <span className="sq" /> POKÉMON SHOWDOWN <span className="sep">//</span> ONCHAIN <span className="sep">//</span> <b>{net}</b>
          </p>
          <h1 className="ow-title ow-spin-title">
            SHOW<span className="dot" /><br />DOWN<span className="period">.</span>
          </h1>
          <p className="ow-lede">
            Your Pokémon card cNFTs become a battle-ready squad. Fight 6v6 on-chain —
            <strong> win the battle, win the card.</strong>
          </p>
          <div className="ow-cta">
            <Link href="/login" className="ow-btn ow-btn-blue"><Icon name="bolt" size={16} /> Connect &amp; play</Link>
            <Link href="/battle" className="ow-btn ow-btn-red"><Icon name="sword" size={16} /> Enter the arena</Link>
          </div>
        </div>

        {/* the card */}
        <div className="ow-spin-dock">
          <Halftone shape="sun" className="ow-spin-sun" />
          {[0, 1, 2, 3, 4, 5].map((i) => <PixelStar key={i} className={`ow-star s${i}`} />)}
          <div className="ow-spin-float">
            <div className="ow-spin-tilt">
              <div ref={card} className="ow-spin-card">
                <div className="ow-spin-face ow-spin-front">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img key={c.id} src={cardImage(c)} alt={`${c.name} — ${c.set} ${c.no}`} draggable={false} decoding="async" />
                  <span className="ow-spin-holo" aria-hidden />
                  <span className="ow-spin-glare" aria-hidden />
                </div>
                <div className="ow-spin-face ow-spin-back" aria-hidden>
                  <span className="ow-back-dots" />
                  <PixelBall className="ow-back-ball" />
                  <span className="ow-back-brand">SHOWDOWN<br />ONCHAIN</span>
                </div>
              </div>
            </div>
          </div>
          <Halftone shape="shadow" className="ow-spin-shadow" />
        </div>

        {/* card entry */}
        <aside className="ow-dex" aria-live="polite">
          <div key={c.id} className="ow-dex-in">
            <div className="ow-dex-top"><span>№ {c.no}</span><span className="ow-dex-rare">{c.rarity}</span></div>
            <h2 className="ow-dex-name">{c.name}</h2>
            <p className="ow-dex-set">{c.set} · {c.year}</p>
            <div className="ow-dex-stats">
              <span className="ow-dex-type">{c.type}</span>
              <span className="ow-dex-hp">HP {c.hp}</span>
            </div>
            <div className="ow-dex-bar"><i style={{ width: `${Math.round((c.hp / 340) * 100)}%` }} /></div>
            {'artist' in c && <p className="ow-dex-artist">Illus. {c.artist}</p>}
            {clientConfig.enablePokemonArt && (
              <div className="ow-dex-fighter">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={`${clientConfig.spriteHost}/gen5ani/${c.species}.gif`} alt="" />
                <span>Fighter form</span>
              </div>
            )}
          </div>
        </aside>

        {/* quest log */}
        <ol className="ow-quest">
          {CHAPTERS.map((ch, i) => (
            <li key={ch.h} className={i === chapter ? 'on' : i < chapter ? 'done' : ''}>
              <span className="ow-quest-n">0{i + 1}</span>
              <div><h3>{ch.h}</h3><p>{ch.p}</p></div>
            </li>
          ))}
        </ol>

        {/* progress */}
        <div className="ow-spin-progress" aria-hidden>
          {SHOW_CARDS.map((s, i) => <i key={s.id} className={i <= index ? 'on' : ''} />)}
        </div>
        <div className="ow-spin-hint" aria-hidden>Scroll <span>▾</span></div>
      </div>
    </section>
  );
}
