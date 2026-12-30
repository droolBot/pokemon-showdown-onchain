'use client';

import type { PointerEvent } from 'react';
import { PlayLink } from './PlayLink';

/** The picture's two single lights: laid over the full one, they turn the other side's light down. */
const LIT = ['left', 'right'] as const;

/**
 * The first screen is one picture that says what the app does: two cards, what each player puts up,
 * and the ball that holds it (scripts/blender/hero-scene.py). It lights up side by side on load, and
 * after that the light leans to the side the pointer is on. All of it is CSS (landing.css).
 */
export function Hero() {
  const lean = (e: PointerEvent<HTMLElement>, on = 1) => {
    const x = ((e.clientX / window.innerWidth) * 2 - 1) * on;
    e.currentTarget.style.setProperty('--l', Math.max(0, -x).toFixed(2));
    e.currentTarget.style.setProperty('--r', Math.max(0, x).toFixed(2));
  };
  return (
    <header className="hx" onPointerMove={(e) => e.pointerType === 'mouse' && lean(e)} onPointerLeave={(e) => lean(e, 0)}>
      <div className="hx-stage">
        <h1 className="hx-h">Win the battle. <span>Win the card.</span></h1>
        <div className="hx-say">
          <p>Stake SOL or a Pokémon card on a 6v6 battle. Escrow holds what both players put up and pays the winner.</p>
          <div className="hx-go">
            <PlayLink className="btn accent xl" />
            <a href="#try" className="btn xl">Try a battle</a>
          </div>
        </div>
        <div className="hx-pic">
          <picture>
            <source media="(max-width: 760px)" srcSet="/art/hero-tall-780.avif 780w, /art/hero-tall-1170.avif 1170w" sizes="100vw" width={1170} height={1230} />
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/art/hero-1600.avif" srcSet="/art/hero-1600.avif 1600w, /art/hero-2560.avif 2560w" sizes="(min-aspect-ratio: 16/10) 160vh, 100vw" width={2560} height={1600} fetchPriority="high"
              alt="Charizard ex and Blastoise ex in display cases, each joined by a line of light to the Poké Ball between them" />
          </picture>
          {LIT.map((s) => (
            // eslint-disable-next-line @next/next/no-img-element
            <img key={s} className={`hx-lit is-${s}`} src={`/art/hero-${s}-1600.avif`} srcSet={`/art/hero-${s}-1600.avif 1600w, /art/hero-${s}-2560.avif 2560w`} sizes="(min-aspect-ratio: 16/10) 160vh, 100vw" alt="" width={2560} height={1600} loading="lazy" />
          ))}
        </div>
        <dl className="hx-pot">
          <div className="is-a"><dt>You stake</dt><dd>0.05 SOL</dd></div>
          <div className="is-pot"><dt>Escrow holds</dt><dd>0.1 SOL</dd></div>
          <div className="is-b"><dt>They stake</dt><dd>0.05 SOL</dd></div>
        </dl>
      </div>
    </header>
  );
}
