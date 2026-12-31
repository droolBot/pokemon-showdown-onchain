'use client';

import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { Arena } from '@/components/battle/Room';
import { Film } from './Film';
import FIGHTS from './try/index.json';

export type TryCard = (typeof FIGHTS)[number];

/** the arena's own battle screen, fetched when a battle starts; until then the room stands empty */
const TryArena = dynamic(() => import('./TryArena'), { ssr: false, loading: () => <div className="bs"><div className="bs-stage"><Arena /></div><div className="bs-deck" /></div> });

/** The hero's button starts it too, from the other end of the page. */
export const startTry = () => window.dispatchEvent(new Event('try-battle'));

/**
 * What you can win, as a film, and in its place a battle to play yourself. There are six, one after the other.
 * The turns were played out in the simulator beforehand (packages/battle-engine/scripts/record-try.ts).
 */
export function TryBattle() {
  const [at, setAt] = useState<number | null>(null);
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const start = () => setAt((n) => n ?? 0);
    window.addEventListener('try-battle', start);
    return () => window.removeEventListener('try-battle', start);
  }, []);
  useEffect(() => { if (at !== null) root.current!.scrollIntoView({ block: 'start' }); }, [at]);

  const next = ((at ?? 0) + 1) % FIGHTS.length;
  return (
    <div id="try" className="try" ref={root}>
      {at === null ? (
        <Film name="pot" title={'Think you’d win?\nPut SOL on\u00a0it.'} say={<>Every card fights as its Pokémon. Escrow pays the winner and we keep 2.5%. Try a battle here first, no wallet needed. <Link href="/docs/battles/wagers">How escrow works</Link></>}
          alt="Pikachu and Mewtwo each ride in on 1 SOL. They crash, and Pikachu is left standing on 1.95 SOL.">
          <button type="button" className="btn accent xl" onClick={startTry}>Try a battle</button>
          <Link href="/battle" className="btn xl">Find an opponent</Link>
        </Film>
      ) : (
        <div className="jp-pad"><TryArena key={at} card={FIGHTS[at]!} next={FIGHTS[next]!.species} onNext={() => setAt(next)} onFail={() => setAt(null)} /></div>
      )}
    </div>
  );
}
