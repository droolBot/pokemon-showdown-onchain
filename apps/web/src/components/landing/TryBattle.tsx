'use client';

import dynamic from 'next/dynamic';
import { useEffect, useRef, useState } from 'react';
import { clientConfig } from '@/lib/clientConfig';
import { cardImage } from './cards';
import SHELF from './try/index.json';

export type TryCard = (typeof SHELF)[number];

/** the arena's own battle screen, fetched when someone sends a card out */
const TryArena = dynamic(() => import('./TryArena'), { ssr: false, loading: () => <div className="try-load" /> });

/**
 * Phones: swipe through real cards, pick one, and play its battle right here. The turns were played
 * out in the simulator beforehand (packages/battle-engine/scripts/record-try.ts).
 */
export function TryBattle() {
  const [at, setAt] = useState(0);
  const [fighting, setFighting] = useState(false);
  const root = useRef<HTMLElement>(null);
  const shelf = useRef<HTMLDivElement>(null);
  const card = SHELF[at]!;

  /** from one card to the next */
  const step = (el: HTMLElement) => (el.children[1] as HTMLElement).offsetLeft - (el.children[0] as HTMLElement).offsetLeft;
  // back from a battle: the shelf is where you left it
  useEffect(() => { const el = shelf.current; if (el) el.scrollLeft = at * step(el); }, [fighting]); // eslint-disable-line react-hooks/exhaustive-deps

  const change = (on: boolean) => {
    setFighting(on);
    root.current?.scrollIntoView({ block: 'start' });
  };

  return (
    <section className="try jp-pad" ref={root} aria-labelledby="try-h">
      <h2 id="try-h">Pick a card and fight</h2>
      {fighting ? <TryArena card={card} onLeave={() => change(false)} /> : (
        <>
          {/* whichever card is in the middle is the one you picked */}
          <div className="try-shelf" ref={shelf} onScroll={(e) => setAt(Math.max(0, Math.min(SHELF.length - 1, Math.round(e.currentTarget.scrollLeft / step(e.currentTarget)))))}>
            {SHELF.map((c, i) => (
              <button key={c.id} type="button" aria-pressed={i === at} aria-label={`Pick ${c.name}`}
                onClick={(e) => e.currentTarget.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' })}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={cardImage(c.id, 480)} alt="" width={480} height={670} loading="lazy" />
              </button>
            ))}
          </div>
          <div className="try-win">
            <div className="try-scene" style={{ ['--bg' as string]: `url(/art/game/bg-${card.place}.png)`, ['--pad' as string]: `url(/art/game/pad-${card.place}.png)` }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img className="me" key={card.species} src={`${clientConfig.spriteHost}/gen5ani/${card.species.toLowerCase()}.gif`} alt="" loading="lazy" />
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img className="them" key={card.trainer} src={`${clientConfig.spriteHost}/trainers/${card.trainer}.png`} alt="" loading="lazy" />
            </div>
            <p aria-live="polite">{card.trainer.toUpperCase()} would like to battle!</p>
            <button type="button" className="btn accent xl" onClick={() => change(true)}>Battle with {card.species}</button>
          </div>
        </>
      )}
    </section>
  );
}
