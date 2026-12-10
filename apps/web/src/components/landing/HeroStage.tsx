'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';
import { Icon } from '@/components/Icon';
import { SHOW_CARDS, cardImage } from './cards';
import type { CardScene, CardState } from './cardScene';
import { ENSO, FOCUS_LINES, Halftone } from './fx';

gsap.registerPlugin(ScrollTrigger);

/**
 * Below the header (PromoHero):
 *  1. Stage (desktop): one real card, centred, turns slowly as you scroll and keeps
 *     dissolving (dither) into other real cards while the camera closes in. One chapter
 *     per thing you can do in the app: a giant word BEHIND the card morphs chapter to
 *     chapter and a note explains the feature and links to it. At the end the camera pulls
 *     back: the card settles whole under a SHOWDOWN masthead (still behind it), with the
 *     brand lockup above and the pitch + buttons along the bottom.
 *     Stage time runs 0..100; the chapters use 0..80, the finale the rest.
 *  2. Lite (phones, reduced motion): no stage; the same chapters as a plain list.
 */

const LITE = '(max-width: 760px), (prefers-reduced-motion: reduce)'; // keep in step with landing.css
const SLOTS = 8;
const CHAPTERS = [
  {
    n: '01', h: 'Collect', icon: 'cards', href: '/collection', cta: 'See your collection', at: [0, 14],
    p: 'Real Pokémon cards, kept in a vault. The cNFT in your Solana wallet is your claim on one, and a fighter for your team.',
  },
  {
    n: '02', h: 'Battle', icon: 'team', href: '/team', cta: 'Build your team', at: [18, 31],
    p: 'Pick up to six cards. Each one becomes its Pokémon in a 6v6 Showdown battle: same card, same fighter, every time.',
  },
  {
    n: '03', h: 'Wager', icon: 'trophy', href: '/battle', cta: 'Start a battle', at: [35, 48],
    p: 'Challenge a friend by username or take a random match. Stake SOL or the card itself; escrow pays the winner.',
  },
  {
    n: '04', h: 'Trade', icon: 'swap', href: '/market', cta: 'Open the market', at: [52, 64],
    p: 'Buy and sell cards with other players, and look up any of 17,000+ cards in the Pokédex.',
  },
  {
    n: '05', h: 'Launch', icon: 'spark', href: '/launch', cta: 'Launch a coin', at: [68, 79],
    p: 'Launch a Pokémon coin. Half of its trading fees buy real cards into a reserve anyone can check.',
  },
] as const;
const WORDS = [...CHAPTERS.map((c) => c.h.toUpperCase()), 'SHOWDOWN'];
const WORD_AT = [...CHAPTERS.map((c) => c.at[0]), 89]; // each word has fully arrived here; it morphs in over the 6 units before
const FINALE = 80;
const OF = String(CHAPTERS.length).padStart(2, '0');

const GLYPHS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ#%&?';
const pad = (w: string) => {
  const s = Math.floor((SLOTS - w.length) / 2);
  return ' '.repeat(s) + w + ' '.repeat(SLOTS - s - w.length);
};
const PADDED = WORDS.map(pad);
const hash = (n: number) => { const x = Math.sin(n) * 43758.5453; return x - Math.floor(x); };
const clamp01 = (x: number) => Math.min(1, Math.max(0, x));

/** a→b, each slot flipping through random glyphs inside its own slice of t∈[0,1]. Deterministic, so scrubbing back replays it. */
function morph(a: string, b: string, t: number) {
  const tick = Math.floor(t * 26);
  let out = '';
  for (let i = 0; i < SLOTS; i++) {
    const x = a[i] ?? ' ';
    const y = b[i] ?? ' ';
    const q = (t - (i / SLOTS) * 0.5) / 0.5;
    if (q <= 0) out += x;
    else if (q >= 1) out += y;
    else out += x === ' ' && y === ' ' ? ' ' : GLYPHS[Math.floor(hash(i * 13.37 + tick * 7.91) * GLYPHS.length)];
  }
  return out;
}

/** Decrypt-in: characters resolve left to right through random glyphs. */
function decrypt(s: string, q: number) {
  let out = '';
  for (let i = 0; i < s.length; i++) {
    const at = (i / s.length) * 0.75;
    const ch = s[i]!;
    out += ch === ' ' || q >= at + 0.25 ? ch : q >= at ? GLYPHS[Math.floor(hash(i * 3.1 + Math.floor(q * 30)) * GLYPHS.length)] : ' ';
  }
  return out;
}

function wordAt(t: number) {
  for (let k = 1; k < PADDED.length; k++) {
    const end = WORD_AT[k]!;
    if (t < end - 6) return PADDED[k - 1]!;
    if (t < end) return morph(PADDED[k - 1]!, PADDED[k]!, (t - end + 6) / 6);
  }
  return PADDED[PADDED.length - 1]!;
}

// how far each giant letter bobs while it waits behind the card (px / deg)
const SCATTER = Array.from({ length: SLOTS }, (_, i) => ({
  y: Math.cos(i * 78.233) * 46,
  r: Math.sin(i * 3.7) * 10,
}));

const ARROW = 'M4 34 C 38 6, 96 4, 138 26 M121 12 L140 27 L119 37';

const Lockup = ({ className }: { className: string }) => (
  <div className={`jp-lock ${className}`}>
    <span className="jp-lock-a">POKÉMON</span>
    <span className="jp-lock-line" aria-hidden />
    <span className="jp-lock-b">ONCHAIN</span>
    <span className="jp-hanko" aria-hidden>REAL<br />CARDS</span>
  </div>
);

const Pitch = ({ className }: { className: string }) => (
  <div className={`jp-end ${className}`}>
    <p>Real Pokémon cards, battle-ready on Solana. <b>Win the battle, win the card.</b></p>
    <div className="jp-cta">
      <Link href="/login" className="jp-btn is-shu"><Icon name="bolt" size={16} /> Connect &amp; play</Link>
      <Link href="/battle" className="jp-btn"><Icon name="sword" size={16} /> Enter the arena</Link>
    </div>
  </div>
);

export function HeroStage({ net }: { net: string }) {
  const root = useRef<HTMLElement>(null);
  const gl = useRef<HTMLDivElement>(null);
  const [face, setFace] = useState(0);
  const [noGl, setNoGl] = useState(false);
  const card = SHOW_CARDS[face]!;

  useEffect(() => {
    if (window.matchMedia(LITE).matches) return; // static page: CSS shows the lite layout
    const el = root.current!;
    const host = gl.current!;
    const page = el.closest<HTMLElement>('.jp') ?? el;
    const nav = document.querySelector<HTMLElement>('.nav');
    const navH = () => nav?.offsetHeight ?? 0;
    const setNav = () => page.style.setProperty('--jp-nav', `${navH()}px`);
    const ro = new ResizeObserver(setNav);
    if (nav) ro.observe(nav);
    setNav();

    // the card's state lives here; three.js (loaded on demand) reads it every frame
    const S: CardState = { rotX: 0.12, rotY: -0.38, rotZ: 0.05, zoom: 0, focus: 0, morph: 0, reveal: 0, lift: 1 };
    let scene: CardScene | null = null;
    let gone = false;
    let ready = false; // art + model are in (or there's no WebGL)
    let seen = false; // the stage has scrolled into view
    let late = false; // waited long enough for slow art
    let introStarted = false;
    const intro = gsap.timeline({ paused: true, defaults: { ease: 'power3.out' } });
    const startIntro = () => {
      if (introStarted || !seen || !(ready || late)) return;
      introStarted = true;
      intro.play();
    };
    const noWebGl = () => { setNoGl(true); ready = true; startIntro(); };
    import('./cardScene')
      .then(({ mountCardScene }) => {
        if (gone) return;
        try {
          scene = mountCardScene(host, S, SHOW_CARDS, (c) => cardImage(c.id), {
            face: setFace,
            ready: () => { ready = true; startIntro(); },
          });
        } catch {
          noWebGl();
        }
      })
      .catch(noWebGl);

    // ---- text painted from stage time (scroll) ----
    const letters = Array.from(el.querySelectorAll<HTMLElement>('.jp-l b'));
    const chP = Array.from(el.querySelectorAll<HTMLElement>('.jp-ch p'));
    const idx = Array.from(el.querySelectorAll<HTMLElement>('.jp-index button'));
    const set = (node: HTMLElement, s: string) => { if (node.textContent !== s) node.textContent = s; };
    // chapter copy decrypts on a clock once its chapter comes up (scrubbing it would leave
    // half-scrambled text on screen whenever someone stops scrolling mid-way)
    const chQ = CHAPTERS.map(() => ({ v: 0 }));
    const paintCh = () => chP.forEach((p, c) => set(p, decrypt(CHAPTERS[c]!.p, chQ[c]!.v)));
    let active = 0;
    let chTween: gsap.core.Tween | null = null;
    const paint = (t: number) => {
      const w = wordAt(t);
      letters.forEach((b, i) => set(b, w[i] === ' ' ? ' ' : w[i]!));
      const now = CHAPTERS.findIndex((c) => t >= c.at[0] && t < c.at[1] + 4);
      if (now !== active) {
        active = now;
        if (now > 0) {
          chTween?.kill();
          chTween = gsap.fromTo(chQ[now]!, { v: 0 }, { v: 1, duration: 0.9, ease: 'none', onUpdate: paintCh });
        }
      }
      paintCh();
      // chapter index: current chapter lit, its bar fills until the next one starts
      idx.forEach((b, k) => {
        const a = CHAPTERS[k]!.at[0];
        const z = CHAPTERS[k + 1]?.at[0] ?? FINALE;
        b.classList.toggle('is-on', t >= a && t < z);
        b.style.setProperty('--p', clamp01((t - a) / (z - a)).toFixed(3));
      });
    };

    let lenis: Lenis | null = null;
    let tl: gsap.core.Timeline | null = null;
    let timer = 0;
    const tick = (time: number) => lenis?.raf(time * 1000);

    const ctx = gsap.context(() => {
      const q = gsap.utils.selector(el);
      const L = q('.jp-l');
      const giant = q('.jp-giant');
      const enso = q('.jp-enso');
      const lines = q('.jp-lines');
      const vh = () => el.querySelector<HTMLElement>('.jp-stage')!.clientHeight;
      const lockY = () => vh() * 0.25; // the letters wait mid-stage; the masthead sits 25% from the top
      // spread each chapter's word across the screen so the card hides only its middle;
      // x is relative to the letter's slot in the final (compact) SHOWDOWN layout
      const giantEl = el.querySelector<HTMLElement>('.jp-giant')!;
      const spreadX = (w: number, i: number) => {
        const k = WORDS[w]!.length;
        const j = i - PADDED[w]!.search(/\S/);
        if (j < 0 || j >= k) return 0;
        const em = parseFloat(getComputedStyle(giantEl).fontSize) || 100;
        const gap = Math.min(1.75 * em, (window.innerWidth * 0.94) / k);
        return (j - (k - 1) / 2) * gap - (i - (SLOTS - 1) / 2) * 0.9 * em;
      };

      // ---- stage intro, once it scrolls into view: dot-matrix field, the card prints itself in dots ----
      intro
        .fromTo(q('.jp-dm'), { '--dm': 0 }, { '--dm': 1, duration: 1.8, ease: 'power2.out' }, 0)
        .to(S, { reveal: 1, duration: 2.4, ease: 'power1.inOut' }, 0.1)
        .fromTo(q('.jp-enso-mask'), { strokeDashoffset: 1 }, { strokeDashoffset: 0, duration: 1.7, ease: 'power2.inOut' }, 0.45)
        .fromTo(letters, { yPercent: 110, opacity: 0 }, { yPercent: 0, opacity: 1, duration: 1, stagger: 0.06 }, 0.55)
        .fromTo(q('.jp-ch-0 .jp-ch-in'), { opacity: 0, y: 18 }, { opacity: 1, y: 0, duration: 0.8 }, 1.0)
        .fromTo(q('.jp-ch-0 .jp-arrow path'), { strokeDashoffset: 1 }, { strokeDashoffset: 0, duration: 0.9, ease: 'power2.inOut' }, 1.2)
        .to(chQ[0]!, { v: 1, duration: 1.2, ease: 'none', onUpdate: paintCh }, 1.05)
        .fromTo(q('.jp-in'), { opacity: 0 }, { opacity: 1, duration: 0.9, stagger: 0.08 }, 1.3);
      ScrollTrigger.create({
        trigger: el,
        start: 'top 65%',
        once: true,
        onEnter: () => {
          seen = true;
          timer = window.setTimeout(() => { late = true; startIntro(); }, 2000);
          startIntro();
        },
      });

      // ---- stage scroll ----
      const TAU = Math.PI * 2;
      const T = gsap.timeline({
        defaults: { ease: 'none' },
        onUpdate: () => paint(T.time()),
        scrollTrigger: { trigger: el, start: () => `top ${navH()}px`, end: 'bottom bottom', scrub: 0.9, invalidateOnRefresh: true },
      });
      tl = T;

      T.to(S, { rotY: 0.55, rotX: -0.06, rotZ: -0.05, morph: 2.7, zoom: 0.1, duration: 30, ease: 'sine.inOut' }, 0)
        .to(S, { rotY: TAU - 0.5, rotX: 0.06, rotZ: 0.06, morph: 4, duration: 22, ease: 'power1.inOut' }, 30)
        .to(S, { rotY: TAU + 0.5, rotX: -0.04, rotZ: -0.05, morph: 8, zoom: 0.24, duration: 28, ease: 'sine.inOut' }, 52)
        // finale: pull back so the whole card settles under the masthead, clear of the pitch
        .to(S, { rotY: TAU - 0.22, rotX: 0.09, rotZ: -0.06, morph: 9, zoom: 0, lift: 0.6, duration: 13, ease: 'power2.inOut' }, FINALE)
        .to(q('.jp-gl'), { yPercent: 9.5, scale: 0.7, duration: 13, ease: 'power2.inOut' }, FINALE); // card spans ~35-84%: under the masthead, above the pitch

      // giant word: bobs behind the card, spread so it reads around it, then slams into the masthead
      T.fromTo(L,
        { y: (i) => lockY() + SCATTER[i]!.y, rotation: (i) => SCATTER[i]!.r, scale: 0.94 },
        { y: (i) => lockY() - SCATTER[i]!.y * 0.5, rotation: (i) => -SCATTER[i]!.r * 0.5, duration: 82 }, 0)
        .fromTo(L, { x: (i) => spreadX(0, i) }, { x: (i) => spreadX(1, i), duration: 6, ease: 'power2.inOut', immediateRender: true }, WORD_AT[1]! - 6);
      for (let w = 2; w < WORDS.length - 1; w++) {
        T.to(L, { x: (i) => spreadX(w, i), duration: 6, ease: 'power2.inOut' }, WORD_AT[w]! - 6);
      }
      T.to(L, { x: 0, y: 0, rotation: 0, scale: 1, duration: 6, ease: 'back.out(1.5)', stagger: 0.3 }, 83)
        .fromTo(giant, { '--fill': 0, '--sw': '2px', '--so': '5px' }, { '--fill': 1, '--sw': '3.5px', '--so': '9px', duration: 3 }, 87);

      // ensō: turns with the card, then the camera flies through it
      T.fromTo(enso, { rotation: -8, scale: 1 }, { rotation: 10, scale: 1.08, duration: FINALE }, 0)
        .to(enso, { scale: 2.8, opacity: 0, duration: 9, ease: 'power2.in' }, FINALE);

      // speed lines while the card whips round through its back, and again at the slam
      T.fromTo(lines, { opacity: 0, scale: 1.15 }, { opacity: 0.85, scale: 1, duration: 6 }, 31)
        .to(lines, { opacity: 0, duration: 6 }, 47)
        .to(lines, { opacity: 1, scale: 0.94, duration: 1.2 }, 87)
        .to(lines, { opacity: 0, duration: 5 }, 89);
      T.fromTo(q('.jp-flash'), { opacity: 0 }, { opacity: 0.6, duration: 0.5 }, 87)
        .to(q('.jp-flash'), { opacity: 0, duration: 2.2 }, 87.5);
      T.to(q('.jp-world'), { keyframes: { x: [0, -10, 9, -6, 4, 0], y: [0, 6, -5, 3, -2, 0] }, duration: 2.4 }, 87.2);

      // chapters
      q('.jp-ch').forEach((ch, c) => {
        const [a, b] = CHAPTERS[c]!.at;
        const side = c % 2 ? 1 : -1;
        if (c > 0) {
          T.fromTo(ch, { autoAlpha: 0, x: side * 34 }, { autoAlpha: 1, x: 0, duration: 4, ease: 'power2.out' }, a)
            .fromTo(ch.querySelector('.jp-arrow path'), { strokeDashoffset: 1 }, { strokeDashoffset: 0, duration: 4 }, a + 1);
        }
        T.to(ch, { autoAlpha: 0, x: -side * 24, duration: 4, ease: 'power2.in' }, b);
      });

      // chrome + finale
      T.to(q('.jp-hint'), { autoAlpha: 0, duration: 3 }, 0.5)
        .to(q('.jp-tag'), { autoAlpha: 0, y: 20, duration: 4 }, FINALE)
        .to(q('.jp-index'), { autoAlpha: 0, y: 12, duration: 3 }, FINALE + 2)
        .to(q('.jp-hud'), { autoAlpha: 0, duration: 3 }, FINALE)
        .to(q('.jp-sun'), { y: () => vh() * 0.095, scale: 0.96, duration: 13, ease: 'power2.inOut' }, FINALE) // stays behind the card
        .fromTo(q('.jp-lock'), { autoAlpha: 0, y: 22 }, { autoAlpha: 1, y: 0, duration: 4, ease: 'power2.out' }, 89)
        .fromTo(q('.jp-hanko'), { autoAlpha: 0, scale: 2.4, rotation: 18 }, { autoAlpha: 1, scale: 1, rotation: -5, duration: 2.2, ease: 'back.out(2.5)' }, 92)
        .fromTo(q('.jp-end'), { autoAlpha: 0, y: 24 }, { autoAlpha: 1, y: 0, duration: 4, ease: 'power2.out' }, 92)
        .set({}, {}, 100);

      paint(0);
    }, el);

    // chapter index: jump to the middle of a chapter
    const indexEl = el.querySelector<HTMLElement>('.jp-index')!;
    const onIndex = (e: MouseEvent) => {
      const b = (e.target as HTMLElement).closest<HTMLElement>('[data-t]');
      const st = tl?.scrollTrigger;
      if (!b || !st) return;
      const y = st.start + ((st.end - st.start) * Number(b.dataset.t)) / 100;
      if (lenis) lenis.scrollTo(y, { duration: 1.6 });
      else window.scrollTo({ top: y, behavior: 'smooth' });
    };
    indexEl.addEventListener('click', onIndex);

    lenis = new Lenis({ lerp: 0.085, wheelMultiplier: 0.9 });
    lenis.on('scroll', ScrollTrigger.update);
    gsap.ticker.add(tick);
    gsap.ticker.lagSmoothing(0);

    // pointer: the card leans toward it
    const stage = el.querySelector<HTMLElement>('.jp-stage')!;
    const onMove = (e: PointerEvent) => {
      const r = stage.getBoundingClientRect();
      scene?.pointer(((e.clientX - r.left) / r.width) * 2 - 1, ((e.clientY - r.top) / r.height) * 2 - 1);
    };
    stage.addEventListener('pointermove', onMove);

    return () => {
      gone = true;
      stage.removeEventListener('pointermove', onMove);
      indexEl.removeEventListener('click', onIndex);
      window.clearTimeout(timer);
      chTween?.kill();
      ro.disconnect();
      intro.kill();
      ctx.revert();
      gsap.ticker.remove(tick);
      lenis?.destroy();
      scene?.dispose();
    };
  }, []);

  return (
    <>
      {/* ---- 1. stage (desktop) ---- */}
      <section className="jp-hero" ref={root} aria-label="What you can do">
        <div className="jp-stage">
          <div className="jp-world">
            {/* paper layer */}
            <div className="jp-dm" aria-hidden />
            <Halftone shape="sun" className="jp-sun" />
            <svg className="jp-lines" viewBox="0 0 1000 1000" preserveAspectRatio="xMidYMid slice" aria-hidden>
              <path d={FOCUS_LINES} />
            </svg>

            {/* under the card */}
            <svg className="jp-enso jp-enso-back" viewBox="0 0 1000 400" aria-hidden>
              <mask id="jp-enso-m1" maskUnits="userSpaceOnUse" x="0" y="0" width="1000" height="400">
                <path className="jp-enso-mask" d={ENSO.line} pathLength={1} />
              </mask>
              <path d={ENSO.back} mask="url(#jp-enso-m1)" />
            </svg>
            <div className="jp-giant" aria-hidden>
              {PADDED[0]!.split('').map((ch, i) => (
                <i className="jp-l" key={i}><b>{ch === ' ' ? ' ' : ch}</b></i>
              ))}
            </div>

            {/* the card */}
            {/* the finale moves this layer, so the no-WebGL still lives inside it */}
            <div className="jp-gl" ref={gl}>
              {noGl && (
                // eslint-disable-next-line @next/next/no-img-element
                <img className="jp-still" src={cardImage(SHOW_CARDS[SHOW_CARDS.length - 1]!.id)} alt="Charizard, Base Set 1999" />
              )}
            </div>

            {/* over the card */}
            <svg className="jp-enso jp-enso-front" viewBox="0 0 1000 400" aria-hidden>
              <mask id="jp-enso-m2" maskUnits="userSpaceOnUse" x="0" y="0" width="1000" height="400">
                <path className="jp-enso-mask" d={ENSO.line} pathLength={1} />
              </mask>
              <path d={ENSO.front} mask="url(#jp-enso-m2)" />
            </svg>

            {CHAPTERS.map((c, i) => (
              <div className={`jp-ch jp-ch-${i} ${i % 2 ? 'is-r' : 'is-l'}`} key={c.n}>
                <div className="jp-ch-in">
                  <span className="jp-ch-n">{c.n} / {OF}</span>
                  <h2><Icon name={c.icon} size={26} /> {c.h}</h2>
                  <p>{c.p}</p>
                  <Link href={c.href} className="jp-ch-go">{c.cta} <span aria-hidden>→</span></Link>
                  <svg className="jp-arrow" viewBox="0 0 144 40" aria-hidden><path d={ARROW} pathLength={1} /></svg>
                </div>
              </div>
            ))}

            <div className="jp-tag jp-in">
              <span className="jp-tag-no">No. {card.no}</span>
              <b>{card.name}</b>
              <span>{card.set} · {card.year}</span>
              <span className="jp-tag-rare">{card.rarity}</span>
            </div>

            <Lockup className="jp-stage-lock" />
            <Pitch className="jp-stage-end" />

            <div className="jp-hud jp-in" aria-hidden>
              <span>Inside the app</span>
              <span>{net} · Card {String(face + 1).padStart(2, '0')}/{SHOW_CARDS.length}</span>
            </div>
            <nav className="jp-index jp-in" aria-label="Features">
              {CHAPTERS.map((c, i) => (
                <button type="button" key={c.n} data-t={(c.at[0] + c.at[1]) / 2} className={i === 0 ? 'is-on' : undefined}>
                  <span>{c.n}</span><b>{c.h}</b><i aria-hidden />
                </button>
              ))}
            </nav>
            <div className="jp-hint jp-in" aria-hidden>Scroll to explore</div>
            <div className="jp-flash" aria-hidden />
          </div>
          <div className="jp-grain" aria-hidden />
        </div>
      </section>

      {/* ---- 2. lite (phones, reduced motion) ---- */}
      <section className="jp-lite" aria-labelledby="jp-lite-h">
        <h2 id="jp-lite-h" className="jp-lite-h">What you can do</h2>
        <ol className="jp-lite-list">
          {CHAPTERS.map((c) => (
            <li className="jp-ch-in" key={c.n}>
              <span className="jp-ch-n">{c.n} / {OF}</span>
              <h3><Icon name={c.icon} size={24} /> {c.h}</h3>
              <p>{c.p}</p>
              <Link href={c.href} className="jp-ch-go">{c.cta} <span aria-hidden>→</span></Link>
            </li>
          ))}
        </ol>
      </section>
    </>
  );
}
