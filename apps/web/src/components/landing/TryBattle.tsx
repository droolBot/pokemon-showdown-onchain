'use client';

import dynamic from 'next/dynamic';
import { useRef, useState } from 'react';
import { Fighter } from '@/components/Fighter';
import { Arena } from '@/components/battle/Room';
import { cardImage } from './cards';
import SHELF from './try/index.json';

export type TryCard = (typeof SHELF)[number];
/** the recordings name trainers in lower case */
export const trainerName = (c: TryCard) => c.trainer[0]!.toUpperCase() + c.trainer.slice(1);

/** the arena's own battle screen, fetched when someone sends a card out; until then the room stands empty */
const TryArena = dynamic(() => import('./TryArena'), { ssr: false, loading: () => <div className="bs"><div className="bs-stage"><Arena /></div><div className="bs-deck" /></div> });

/**
 * Pick one of six real cards and play its battle right here, in the arena it will be fought in: the card
 * stands on your platform and turns into its fighter when the battle starts. The turns were played out in the simulator beforehand
 * (packages/battle-engine/scripts/record-try.ts).
 */
export function TryBattle() {
  const [card, setCard] = useState<TryCard>(SHELF[0]!);
  const [fighting, setFighting] = useState(false);
  const root = useRef<HTMLElement>(null);
  const change = (on: boolean) => {
    setFighting(on);
    root.current?.querySelector('.try-at')?.scrollIntoView({ block: 'start' });
  };

  return (
    <section id="try" className="try jp-pad" ref={root} aria-labelledby="try-h">
      <div className="try-head">
        <h2 id="try-h" className="lp-h">Pick a card and fight</h2>
        <p>Six real cards. Each one turns into the Pokémon it fights as. No wallet needed.</p>
      </div>
      <div className="try-at">
        {fighting ? <TryArena card={card} onLeave={() => change(false)} /> : (
          <div className="bs">
            <div className="bs-stage try-stage">
              <Arena lazy />
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <div className="bs-pot"><img src="/art/ball-640.webp" alt="" loading="lazy" /></div>
              <div key={card.foe} className="stands"><Fighter species={card.foe} alt={card.foe} loading="lazy" /></div>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img key={card.id} className="scan try-card" src={cardImage(card.id, 720)} alt={`${card.name}, the card`} width={720} height={1006} loading="lazy" />
              <p className="try-who is-a"><b>{card.species}</b><span>Level {card.level}</span></p>
              <p className="try-who is-b"><b>{trainerName(card)}</b><span>sends out {card.foe}</span></p>
            </div>
            <div className="bs-deck try-shelf" role="group" aria-label="Your card">
              {SHELF.map((c) => (
                <button key={c.id} type="button" className="cursor-target" aria-pressed={c === card} aria-label={c.name} onClick={() => setCard(c)}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img className="scan" src={cardImage(c.id, 480)} alt="" width={480} height={670} loading="lazy" />
                </button>
              ))}
            </div>
            <button type="button" className="btn accent xl try-go" onClick={() => change(true)}>Battle with {card.species}</button>
          </div>
        )}
      </div>
    </section>
  );
}
