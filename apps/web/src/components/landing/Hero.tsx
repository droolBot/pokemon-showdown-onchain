'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { cardImage } from './cards';
import { mountMatch, pose } from './matchScene';
import { startTry } from './TryBattle';

const CARDS = { a: cardImage('sv3pt5-199'), b: cardImage('me2-125') };
const UPRIGHT = '(max-width: 760px), (max-height: 500px), (orientation: portrait)'; // keep in step with landing.css

/**
 * The first screen is a coin about to buy: a card it holds close by, the next one across the floor. A reserve buys
 * any card with the name its coin picked, so both are Charizards. Scrolling plays the purchase out, until the second
 * card stands beside the first (matchScene.ts). Upright and small screens get a still picture of the same scene.
 */
export function Hero() {
  const root = useRef<HTMLElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [upright, setUpright] = useState(true); // until the browser has said
  const [flat, setFlat] = useState(false); // no WebGL here

  useEffect(() => {
    const mq = window.matchMedia(UPRIGHT), on = () => setUpright(mq.matches);
    on();
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  useEffect(() => {
    if (upright) return;
    const el = root.current!, calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const scene = mountMatch(canvas.current!, CARDS, { fail: () => setFlat(true) }, calm ? pose : undefined);
    if (!scene) { setFlat(true); return; }
    if (calm) return scene.dispose;
    const onScroll = () => {
      const p = Math.min(1, Math.max(0, -el.getBoundingClientRect().top / (el.offsetHeight - window.innerHeight)));
      scene.to(p);
      el.style.setProperty('--won', String(Math.min(1, Math.max(0, (p - 0.74) * 6))));
    };
    const onMove = (e: PointerEvent) => { if (e.pointerType === 'mouse') scene.pointer((e.clientX / window.innerWidth) * 2 - 1, (e.clientY / window.innerHeight) * 2 - 1); };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('pointermove', onMove, { passive: true });
    return () => { window.removeEventListener('scroll', onScroll); window.removeEventListener('pointermove', onMove); scene.dispose(); };
  }, [upright]);

  return (
    <header className="hx" ref={root}>
      <div className="hx-room">
        <h1 className="hx-h">Launch a coin. <span>It buys cards.</span></h1>
        <div className="hx-say">
          <p>Pick a Pokémon. Half of your coin’s trading fees buy its cards, one after another, into a reserve anyone can check.</p>
          <div className="hx-go">
            <Link href="/launch" className="btn accent xl">Launch a coin</Link>
            <a href="#try" className="btn xl" onClick={startTry}>Try a battle</a>
          </div>
        </div>
        <picture className={flat ? 'hx-still is-on' : 'hx-still'}>
          <source media={UPRIGHT} srcSet="/art/buy-tall-780.avif 780w, /art/buy-tall-1170.avif 1170w" sizes="100vw" width={1170} height={1290} />
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={flat ? '/art/buy-1920.avif' : undefined} alt="Charizard ex close by in warm light, Mega Charizard X ex across the dark floor in blue light" width={1920} height={1080} fetchPriority="high" />
        </picture>
        <canvas className="hx-gl" ref={canvas} aria-hidden />
        <p className="hx-won" aria-hidden>Your coin just bought it.</p>
      </div>
    </header>
  );
}
