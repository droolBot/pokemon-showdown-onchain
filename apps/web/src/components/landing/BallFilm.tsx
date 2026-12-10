'use client';

import { useEffect, useRef, useState } from 'react';
import { preload } from 'react-dom';
import gsap from 'gsap';
import { cardImage } from './cards';

/**
 * The hero's painting, then its film. An ensō paints itself into a Poké Ball (CSS masks, no
 * JS: see landing.css). Once it is painted the ball starts to open, chapter after chapter: its
 * face parts (the red top slides up behind the ring, the band and button slide down), and the
 * product comes out of it: a battle staked in escrow, a wallet of cards that fight, a market
 * buy, a coin whose fees buy its card. Each scene is recalled into the ball, the ball closes
 * with a capture wobble, and the next one opens. The tabs under it jump between chapters; it
 * pauses while hovered or off screen. Phones and reduced motion get the finished painting.
 */

const LITE = '(max-width: 760px), (prefers-reduced-motion: reduce)'; // keep in step with landing.css
const ART = ['wash', 'enso', 'band-l', 'band-r', 'button'] as const;
const LEN = 7.6; // one chapter, seconds
const OUT = 6.0; // when a chapter starts recalling its scene
const PAINTED = 4.6; // the CSS painting (incl. seal) is done by then

type Chapter = { key: 'battle' | 'collect' | 'market' | 'launch'; k: string; tab: string; cap: string };
const chaptersFor = (devnet: boolean): Chapter[] => [
  { key: 'battle', k: '対戦', tab: 'Battle', cap: 'Stake SOL or the card itself. Escrow pays the winner.' },
  { key: 'collect', k: '収集', tab: 'Collect', cap: 'Every card you own fights as its Pokémon, the same one every time.' },
  {
    key: 'market', k: '市場', tab: 'Market',
    cap: devnet ? 'Buy any card or sell yours. It lands in your wallet as you pay.' : 'See what each card is worth, and buy where it trades.',
  },
  { key: 'launch', k: '発行', tab: 'Launch', cap: 'Launch a Pokémon coin. Half its trading fees buy the card it is named for.' },
];

const FAN = ['swsh12-186', 'sv3pt5-205', 'sv8-238', 'swsh7-215', 'base1-15', 'swsh7-218'];
const LOTS = [
  { id: 'sv3pt5-6', price: '0.06 SOL' },
  { id: 'base1-4', price: '0.12 SOL' },
  { id: 'sv3pt5-199', price: '0.30 SOL' },
];

const Card = ({ id, c }: { id: string; c: string }) => (
  <span className={`wf-card ${c}`}>
    {/* eslint-disable-next-line @next/next/no-img-element */}
    <img src={cardImage(id, 480)} alt="" width={480} height={670} decoding="async" />
  </span>
);

/** A two-character seal, carved: the characters are paper, the ink is vermilion. */
const Seal = () => (
  <svg className="wh-seal" viewBox="0 0 56 100" role="img" aria-label="対決, showdown">
    <defs>
      <filter id="wh-stamp" x="-8%" y="-8%" width="116%" height="116%">
        <feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves="2" seed="7" result="n" />
        <feColorMatrix in="n" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -2.4 2.1" result="speck" />
        <feComposite in="SourceGraphic" in2="speck" operator="in" result="ink" />
        <feTurbulence type="fractalNoise" baseFrequency="0.05" numOctaves="2" seed="3" result="w" />
        <feDisplacementMap in="ink" in2="w" scale="2.4" xChannelSelector="R" yChannelSelector="G" />
      </filter>
      {/* a brush edge for lines drawn in the film */}
      <filter id="wf-rough" x="-5%" y="-20%" width="110%" height="140%">
        <feTurbulence type="fractalNoise" baseFrequency="0.35" numOctaves="2" seed="5" result="n" />
        <feDisplacementMap in="SourceGraphic" in2="n" scale="0.5" xChannelSelector="R" yChannelSelector="G" />
      </filter>
      <mask id="wh-seal-m">
        <rect width="56" height="100" fill="#fff" />
        <text x="28" y="43" textAnchor="middle" fill="#000">対</text>
        <text x="28" y="86" textAnchor="middle" fill="#000">決</text>
      </mask>
    </defs>
    <rect x="3" y="3" width="50" height="94" rx="3" fill="var(--c-red)" mask="url(#wh-seal-m)" filter="url(#wh-stamp)" />
  </svg>
);

const Cursor = () => (
  <svg className="wf-cursor" viewBox="0 0 16 22" aria-hidden>
    <path d="M1.5 1.2v16.4l4.3-3.9 3 6.6 2.6-1.2-3-6.4h6z" />
  </svg>
);

// ---- choreography ----
type Q = (s: string) => Element[];
type TL = gsap.core.Timeline;
const P = (x: number, y: number) => ({ left: `${x}%`, top: `${y}%` });
const show = { autoAlpha: 1, scale: 1 };
/** fly out of the ball's seam to a spot */
const popTo = (tl: TL, el: Element[] | Element, x: number, y: number, rot: number, t: number, extra: gsap.TweenVars = {}) =>
  tl.to(el, { ...P(x, y), ...show, rotation: rot, duration: 0.75, ease: 'back.out(1.35)', ...extra }, t);
/** stacked values (seek-safe, unlike text written from callbacks): show the k-th */
const swap = (tl: TL, vals: Element[], k: number, t: number) =>
  tl.to(vals, { autoAlpha: (i: number) => (i === k ? 1 : 0), duration: 0.18 }, t);
const tap = (tl: TL, q: Q, scene: string, x: number, y: number, t: number) =>
  tl.fromTo(q(`.wf-${scene} .wf-tap`), { ...P(x, y), autoAlpha: 0.9, scale: 0.3 }, { autoAlpha: 0, scale: 1.5, duration: 0.5, ease: 'power2.out', immediateRender: false }, t);
const stamp = (tl: TL, el: Element[], x: number, y: number, rot: number, t: number) =>
  tl.fromTo(el, { ...P(x, y), autoAlpha: 0, scale: 1.9, rotation: rot - 14 }, { autoAlpha: 1, scale: 1, rotation: rot, duration: 0.32, ease: 'power4.in', immediateRender: false }, t);

const SCENES: Record<Chapter['key'], (tl: TL, q: Q) => void> = {
  battle(tl, q) {
    const s = (c: string) => q(`.wf-battle ${c}`);
    tl.set(s('.wf-hp s'), { scaleX: 1 }, 0).set(s('.wf-pot .b'), { autoAlpha: 0 }, 0).set(s('.wf-pot .a'), { autoAlpha: 1 }, 0)
      .set(s('.wf-h2 .n > span'), { autoAlpha: (i: number) => (i ? 0 : 1) }, 0)
      .set(s('.wf-b1'), { zIndex: 3 }, 0).set(s('.wf-b2'), { zIndex: 2 }, 0).set(s('.wf-slash'), { '--p': -10 }, 0);
    popTo(tl, s('.wf-b1'), 31, 48, -7, 0.55);
    popTo(tl, s('.wf-b2'), 69, 48, 7, 0.63);
    popTo(tl, s('.wf-h1'), 31, 21, 0, 0.9, { ease: 'power3.out', duration: 0.5 });
    popTo(tl, s('.wf-h2'), 69, 21, 0, 0.96, { ease: 'power3.out', duration: 0.5 });
    popTo(tl, s('.wf-vs'), 50, 44, -6, 1.05, { ease: 'back.out(2.2)', duration: 0.45 });
    popTo(tl, s('.wf-pot'), 50, 82, 0, 1.15, { ease: 'power3.out', duration: 0.5 });
    // two hits: Charizard lunges, a vermilion stroke cuts across Blastoise, its HP drains
    const hit = (t: number, hp: number) => {
      tl.to(s('.wf-b1'), { left: '35%', rotation: -2, duration: 0.16, ease: 'power2.in' }, t)
        .to(s('.wf-b1'), { left: '31%', rotation: -7, duration: 0.5, ease: 'power3.out' }, t + 0.16)
        .fromTo(s('.wf-slash'), { ...P(69, 47), autoAlpha: 1, scale: 1, rotation: 0, '--p': -10 }, { '--p': 110, duration: 0.22, ease: 'power2.in', immediateRender: false }, t + 0.1)
        .to(s('.wf-slash'), { autoAlpha: 0, duration: 0.35 }, t + 0.45)
        .to(s('.wf-b2'), { keyframes: { left: ['69%', '70.6%', '67.8%', '69.8%', '69%'] }, duration: 0.32, ease: 'none' }, t + 0.22)
        .to(s('.wf-h2 s'), { scaleX: hp / 100, duration: 0.55, ease: 'power2.out' }, t + 0.26);
    };
    hit(1.85, 40);
    swap(tl, s('.wf-h2 .n > span'), 1, 2.2);
    hit(2.75, 0);
    swap(tl, s('.wf-h2 .n > span'), 2, 3.1);
    // knocked out; the winner is stamped; escrow pays out, and the losing card changes hands
    tl.to(s('.wf-b2'), { top: '52%', rotation: 18, filter: 'grayscale(1) brightness(1.04)', autoAlpha: 0.6, duration: 0.6, ease: 'power2.in' }, 3.35);
    tl.to(s('.wf-vs'), { autoAlpha: 0, scale: 0.7, duration: 0.25, ease: 'power2.in' }, 3.55);
    stamp(tl, s('.wf-win'), 40, 63, -8, 3.75);
    tl.to(s('.wf-pot .a'), { autoAlpha: 0, duration: 0.25 }, 4.2)
      .to(s('.wf-pot .b'), { autoAlpha: 1, duration: 0.3 }, 4.35)
      .set(s('.wf-b2'), { zIndex: 1 }, 4.45)
      .to(s('.wf-b2'), { left: '45%', top: '49%', rotation: 4, scale: 0.9, filter: 'grayscale(0) brightness(1)', autoAlpha: 1, duration: 0.8, ease: 'power3.inOut' }, 4.45)
      .to(s('.wf-h2'), { autoAlpha: 0, duration: 0.3 }, 4.45);
  },

  collect(tl, q) {
    const s = (c: string) => q(`.wf-collect ${c}`);
    const fan = s('.wf-f');
    tl.set(s('.wf-ring'), { '--p': -8 }, 0).set(fan, { zIndex: 1 }, 0)
      .set(s('.wf-wallet .a'), { autoAlpha: 1 }, 0).set(s('.wf-wallet .b'), { autoAlpha: 0 }, 0);
    fan.forEach((f, i) => {
      const a = -24 + i * 9.6;
      const r = (a * Math.PI) / 180;
      popTo(tl, f, 50 + 64 * Math.sin(r), 112 - 64 * Math.cos(r), a, 0.55 + i * 0.07);
    });
    popTo(tl, s('.wf-wallet'), 50, 84, 0, 1.2, { ease: 'power3.out', duration: 0.5 });
    // one card comes forward and shows the fighter it always is
    const pika = fan[2]!;
    fan.filter((f) => f !== pika).forEach((f, j) =>
      tl.to(f, { ...P(42 + j * 4, 74), rotation: (j - 2) * 5, scale: 0.5, duration: 0.7, ease: 'power3.inOut' }, 2.0 + j * 0.03));
    tl.to(pika, { ...P(33, 45), rotation: -3, scale: 1.45, zIndex: 3, duration: 0.7, ease: 'power3.inOut' }, 2.0);
    popTo(tl, s('.wf-sheet'), 67, 46, 0, 2.45, { ease: 'power3.out', duration: 0.6 });
    tl.fromTo(s('.wf-sheet li'), { autoAlpha: 0, x: -8 }, { autoAlpha: 1, x: 0, duration: 0.35, stagger: 0.12, immediateRender: false }, 2.8);
    tl.set(s('.wf-ring'), { ...P(31.5, 45), autoAlpha: 1, scale: 1, rotation: 0 }, 3.55)
      .to(s('.wf-ring'), { '--p': 372, duration: 0.7, ease: 'power2.inOut' }, 3.55);
    tl.to(s('.wf-wallet .a'), { autoAlpha: 0, duration: 0.25 }, 4.1).fromTo(s('.wf-wallet .b'), { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.3, immediateRender: false }, 4.3);
  },

  market(tl, q) {
    const s = (c: string) => q(`.wf-market ${c}`);
    const lots = s('.wf-lot');
    const buy = lots[1]!;
    tl.set(s('.wf-qt'), { clipPath: 'inset(0 100% 0 0)' }, 0)
      .set(s('.wf-ok .b'), { autoAlpha: 0 }, 0).set(s('.wf-ok .a'), { autoAlpha: 1 }, 0).set(lots, { zIndex: 1 }, 0);
    popTo(tl, s('.wf-q'), 50, 19, 0, 0.55, { ease: 'power3.out', duration: 0.55 });
    tl.to(s('.wf-qt'), { clipPath: 'inset(0 0% 0 0)', duration: 0.6, ease: 'steps(9)' }, 0.85);
    lots.forEach((l, i) => popTo(tl, l, 25 + i * 25, 49, (i - 1) * 3, 1.15 + i * 0.08));
    // the cursor picks the middle lot, the wallet asks, the card is delivered
    tl.fromTo(s('.wf-cursor'), { ...P(66, 92), autoAlpha: 0, scale: 1 }, { autoAlpha: 1, duration: 0.25, immediateRender: false }, 1.7)
      .to(s('.wf-cursor'), { ...P(56.6, 62.8), duration: 0.75, ease: 'power2.inOut' }, 1.75)
      .to(buy, { top: '47.5%', scale: 1.05, duration: 0.3, ease: 'power2.out' }, 2.35);
    tap(tl, q, 'market', 56.1, 62.1, 2.55);
    tl.to(lots.filter((l) => l !== buy), { autoAlpha: 0.35, duration: 0.4 }, 2.65);
    popTo(tl, s('.wf-approve'), 62, 64, 0, 2.7, { ease: 'power3.out', duration: 0.5 });
    tl.to(s('.wf-cursor'), { ...P(62.6, 71.2), duration: 0.5, ease: 'power2.inOut' }, 3.0);
    tap(tl, q, 'market', 62, 70.6, 3.55);
    tl.to(s('.wf-ok .a'), { autoAlpha: 0, duration: 0.15 }, 3.6).to(s('.wf-ok .b'), { autoAlpha: 1, duration: 0.2 }, 3.65)
      .to(s('.wf-approve'), { autoAlpha: 0, scale: 0.92, duration: 0.3 }, 3.95)
      .to(s('.wf-cursor'), { autoAlpha: 0, duration: 0.3 }, 3.95)
      .to(buy, { top: '49%', scale: 1, duration: 0.4, ease: 'power2.inOut' }, 3.95);
    stamp(tl, s('.wf-sold'), 50, 42, -9, 4.2);
    popTo(tl, s('.wf-got'), 50, 79, 0, 4.5, { ease: 'back.out(1.6)', duration: 0.55 });
  },

  launch(tl, q) {
    const s = (c: string) => q(`.wf-launch ${c}`);
    const drops = s('.wf-drop');
    tl.set(s('.wf-meter s'), { scaleY: 0 }, 0).set(q('.wf-chart path'), { strokeDashoffset: 1 }, 0)
      .set(q('.wf-chart'), { autoAlpha: 1 }, 1.0);
    popTo(tl, s('.wf-coin'), 27, 30, -8, 0.55);
    tl.fromTo(s('.wf-coin'), { rotationY: 0 }, { rotationY: 360, transformPerspective: 1600, duration: 1.1, ease: 'power2.inOut', immediateRender: false }, 1.25)
      .to(q('.wf-chart path'), { strokeDashoffset: 0, duration: 1.5, ease: 'power1.inOut' }, 1.0);
    popTo(tl, s('.wf-meter'), 76, 58, 0, 1.3, { ease: 'power3.out', duration: 0.55 });
    // fees drip off the chart into the reserve until it can buy the card
    const from: [number, number][] = [[44, 56], [52, 50], [58, 47], [62, 43], [66, 38]];
    drops.forEach((d, i) => {
      const [x, y] = from[i]!;
      const t = 1.9 + i * 0.3;
      tl.fromTo(d, { ...P(x, y), autoAlpha: 1, scale: 1 }, { ...P(76, 52), scale: 0.5, duration: 0.42, ease: 'power2.in', immediateRender: false }, t)
        .to(d, { autoAlpha: 0, duration: 0.08 }, t + 0.42)
        .to(s('.wf-meter s'), { scaleY: (i + 1) / drops.length, duration: 0.3, ease: 'power2.out' }, t + 0.42);
    });
    popTo(tl, s('.wf-target'), 76, 25, 6, 3.6, { duration: 0.6 });
    tl.to(s('.wf-meter s'), { scaleY: 0, duration: 0.5, ease: 'power2.in' }, 3.75);
    stamp(tl, s('.wf-buyseal'), 84, 34, 8, 4.15);
    popTo(tl, s('.wf-bought'), 66, 86, 0, 4.4, { ease: 'power3.out', duration: 0.5 });
    tl.to(q('.wf-chart'), { autoAlpha: 0, duration: 0.4 }, OUT);
  },
};

export function BallFilm({ devnet }: { devnet: boolean }) {
  const fig = useRef<HTMLElement>(null);
  const reel = useRef<HTMLDivElement>(null);
  const jumpTo = useRef<(k: number) => void>(() => {});
  const chapters = chaptersFor(devnet);
  const [on, setOn] = useState(-1);
  for (const a of ART) preload(`/art/${a}.webp`, { as: 'image', fetchPriority: 'high' });

  useEffect(() => {
    const el = fig.current;
    if (!el || window.matchMedia(LITE).matches) return;
    const q = gsap.utils.selector(el) as Q;
    const tabs = Array.from(reel.current?.querySelectorAll<HTMLElement>('button') ?? []);
    let film: TL | null = null;
    let current = -1;
    let started = false;

    const ctx = gsap.context(() => {
      gsap.set(q('.wf-s > *'), { xPercent: -50, yPercent: -50, autoAlpha: 0 });
      gsap.set(q('.wf-cursor'), { xPercent: -9, yPercent: -5 }); // the arrow's tip is the point
      const lid = q('.wh-lid');
      const seam = q('.wh-seam');
      const sun = q('.wh-sun, .wh-glow');
      film = gsap.timeline({
        paused: true,
        repeat: -1,
        onUpdate() {
          const t = film!.time();
          const k = Math.min(chapters.length - 1, Math.floor(t / LEN));
          if (k !== current) { current = k; setOn(k); }
          tabs.forEach((b, i) => b.style.setProperty('--prog', i === k ? ((t - k * LEN) / LEN).toFixed(3) : '0'));
        },
      });
      chapters.forEach((c, k) => {
        const tl = gsap.timeline();
        // every chapter starts from the closed ball and an empty stage, so any jump lands clean
        tl.set(q('.wf-s > *'), { ...P(50, 52), autoAlpha: 0, scale: 0.2, rotation: 0, filter: 'none' }, 0)
          .set(lid, { yPercent: 0, scaleY: 1 }, 0).set(seam, { yPercent: 0 }, 0)
          .set(sun, { autoAlpha: 0, scale: 0.55 }, 0).set(q('.wh-orb'), { rotation: 0 }, 0)
          .set(q('.wf-chart'), { autoAlpha: 0 }, 0);
        // open: the button lights, the face parts, light blooms inside
        tl.fromTo(q('.wf-pulse'), { autoAlpha: 0.9, scale: 0.7 }, { autoAlpha: 0, scale: 1.8, duration: 0.6, ease: 'power2.out', immediateRender: false }, 0)
          .to(lid, { yPercent: -52, scaleY: 0.84, duration: 0.85, ease: 'power3.inOut' }, 0.2)
          .to(seam, { yPercent: 48, duration: 0.85, ease: 'power3.inOut' }, 0.2)
          .to(sun, { autoAlpha: (i: number) => (i ? 1 : 0.34), scale: 1, duration: 1.1, ease: 'power2.out' }, 0.32);
        SCENES[c.key](tl, q);
        // recall into the ball, close it, wobble once like a capture
        tl.to(q(`.wf-${c.key} > *`), { ...P(50, 52), scale: 0.12, autoAlpha: 0, duration: 0.45, ease: 'power2.in', stagger: 0.015 }, OUT)
          .to(sun, { autoAlpha: 0, scale: 0.55, duration: 0.5, ease: 'power2.in' }, OUT + 0.1)
          .to(lid, { yPercent: 0, scaleY: 1, duration: 0.5, ease: 'power3.in' }, OUT + 0.3)
          .to(seam, { yPercent: 0, duration: 0.5, ease: 'power3.in' }, OUT + 0.3)
          .to(q('.wh-orb'), { keyframes: { rotation: [0, -4, 3, -1.4, 0] }, duration: 0.8, ease: 'sine.inOut' }, OUT + 0.8)
          .set({}, {}, LEN);
        film!.add(tl, k * LEN);
      });
    }, el);

    if (process.env.NODE_ENV !== 'production') Object.assign(window, { __film: film }); // seek it from devtools / screenshots
    const play = () => { if (!started) { started = true; film?.play(0); } };
    // wait for the painting and the film's cards (never a blank card on stage)
    const imgs = q('.wf-card img') as HTMLImageElement[];
    const loaded = Promise.allSettled(imgs.map((i) => i.decode()));
    const wait = Math.max(0.4, PAINTED - performance.now() / 1000);
    const go = gsap.delayedCall(wait, () => { void loaded.then(play); });

    jumpTo.current = (k: number) => {
      go.kill();
      started = true;
      film?.seek(k * LEN, false).play();
    };

    let hover = false;
    let seen = true;
    const sync = () => { if (started) { if (hover || !seen) film?.pause(); else film?.play(); } };
    const enter = () => { hover = true; sync(); };
    const leave = () => { hover = false; sync(); };
    el.addEventListener('pointerenter', enter);
    el.addEventListener('pointerleave', leave);
    const io = new IntersectionObserver(([e]) => { seen = !!e?.isIntersecting; sync(); });
    io.observe(el);

    return () => {
      go.kill();
      io.disconnect();
      el.removeEventListener('pointerenter', enter);
      el.removeEventListener('pointerleave', leave);
      ctx.revert();
    };
    // chapters only differ in copy between networks; the timeline doesn't depend on it
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="wh-art">
      <figure className="wh-ball" ref={fig}>
        <div className="wh-orb">
          {/* inside the ball: light, and the chart the launch scene draws */}
          <div className="wh-win" aria-hidden>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img className="wh-sun" src="/art/sun.webp" alt="" width={900} height={900} decoding="async" />
            <span className="wh-glow" />
            <svg className="wf-chart" viewBox="0 0 100 100" preserveAspectRatio="none">
              <path pathLength={1} d="M17 66c4-2 6 3 10-1s5-6 9-4 5 3 9-2 4-6 8-5 4 2 7-3 3-7 7-8 4 1 6-4" />
            </svg>
          </div>
          {/* the ball's face: parts when it opens */}
          <div className="wh-face" aria-hidden>
            <div className="wh-lid">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img className="wh-l wh-wash" src="/art/wash.webp" alt="" width={1200} height={1200} decoding="async" />
            </div>
            <div className="wh-seam">
              {ART.slice(2).map((a) => (
                // eslint-disable-next-line @next/next/no-img-element
                <img key={a} className={`wh-l wh-${a}`} src={`/art/${a}.webp`} alt="" width={1200} height={1200} decoding="async" />
              ))}
            </div>
          </div>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className="wh-l wh-enso" src="/art/enso.webp" alt="" width={1200} height={1200} decoding="async" />
          <span className="wf-pulse" aria-hidden />
        </div>

        {/* what comes out of it */}
        <div className="wf" aria-hidden>
          <div className="wf-s wf-battle">
            <Card id="base1-4" c="wf-b1" />
            <Card id="base1-2" c="wf-b2" />
            <div className="wf-chip wf-hp wf-h1"><b>Charizard</b><span className="n"><span>120</span></span><i><s /></i></div>
            <div className="wf-chip wf-hp wf-h2"><b>Blastoise</b><span className="n"><span>100</span><span>40</span><span>0</span></span><i><s /></i></div>
            <span className="wf-seal wf-vs" lang="ja">対</span>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img className="wf-slash" src="/art/slash.webp" alt="" width={700} height={700} decoding="async" />
            <span className="wf-seal wf-win" lang="ja">勝</span>
            <div className="wf-chip wf-pot">
              <span className="a"><b>2 SOL</b> held in escrow</span>
              <span className="b">Winner gets <b>2 SOL and the card</b></span>
            </div>
          </div>

          <div className="wf-s wf-collect">
            {FAN.map((id, i) => <Card key={id} id={id} c={`wf-f wf-f${i}`} />)}
            <div className="wf-chip wf-wallet">
              <span className="a"><b>6 cards</b> in your wallet</span>
              <span className="b">Same card, <b>same fighter</b></span>
            </div>
            <div className="wf-chip wf-sheet">
              <b>Pikachu</b>
              <span>Lv 50, Electric</span>
              <ul><li>Thunderbolt</li><li>Volt Tackle</li><li>Iron Tail</li><li>Quick Attack</li></ul>
            </div>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img className="wf-ring" src="/art/ring.webp" alt="" width={600} height={600} decoding="async" />
          </div>

          <div className="wf-s wf-market">
            <div className="wf-chip wf-q">
              <svg viewBox="0 0 20 20" aria-hidden><circle cx="8.5" cy="8.5" r="5.5" /><path d="m13 13 4.5 4.5" /></svg>
              <span className="wf-qt">charizard</span>
            </div>
            {LOTS.map((l, i) => (
              <figure key={l.id} className={`wf-lot wf-l${i}`}>
                <Card id={l.id} c="" />
                <figcaption><b>{l.price}</b><span>Buy</span></figcaption>
              </figure>
            ))}
            <div className="wf-chip wf-approve">
              <b>Approve in your wallet</b>
              <span>Charizard, Base Set</span>
              <span className="wf-amt-row"><span>You pay</span><b>0.12 SOL</b></span>
              <span className="wf-ok"><span className="a">Approve</span><span className="b">Signed</span></span>
            </div>
            <div className="wf-chip wf-got">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={cardImage('base1-4', 480)} alt="" width={480} height={670} decoding="async" />
              <span>Delivered to <b>your wallet</b></span>
            </div>
            <span className="wf-sold">Sold</span>
            <Cursor />
            <span className="wf-tap" />
          </div>

          <div className="wf-s wf-launch">
            <div className="wf-coin">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={cardImage('base1-4', 480)} alt="" width={480} height={670} decoding="async" />
              <b>$CHAR</b>
            </div>
            <div className="wf-chip wf-meter">
              <b>Card reserve</b>
              <i><s /></i>
              <span>Half of every fee. Buys at <b>0.30 SOL</b></span>
            </div>
            {[0, 1, 2, 3, 4].map((i) => <span key={i} className="wf-drop" />)}
            <Card id="sv3pt5-199" c="wf-target" />
            <span className="wf-seal wf-buyseal" lang="ja">買</span>
            <div className="wf-chip wf-bought"><span><b>Charizard ex</b> bought for the reserve</span></div>
          </div>
        </div>

        <div className="wh-sign">
          <p className="wh-ins" lang="ja">本物のポケモンカードで、対決。</p>
          <Seal />
        </div>
        <figcaption className="sr-only">
          An ensō brush circle painted into a Poké Ball. It opens on four scenes from the app: a staked battle, your
          cards as fighters, a market buy, and a coin whose fees buy a card.
        </figcaption>
      </figure>

      <div className="wh-reel" ref={reel}>
        {chapters.map((c, k) => (
          <button key={c.key} type="button" className={k === on ? 'is-on' : ''} aria-pressed={k === on} onClick={() => jumpTo.current(k)}>
            <span className="k" lang="ja" aria-hidden>{c.k}</span>
            {c.tab}
            <i aria-hidden />
          </button>
        ))}
      </div>
      <p className="wh-cap">{chapters[Math.max(0, on)]!.cap}</p>
    </div>
  );
}
