'use client';

import { usePathname } from 'next/navigation';
import { isRedone } from '@/components/AppShell';
import { clientConfig } from '@/lib/clientConfig';
import './page-sprites.css';

/** The original site's backdrop: faint Pokémon floating behind everything. */
const FLOATERS = [
  { id: 'pikachu', top: '13%', left: '5%', size: 116, dur: 7.0, delay: 0.0 },
  { id: 'charizard', top: '63%', left: '3%', size: 148, dur: 9.0, delay: 1.2 },
  { id: 'bulbasaur', top: '22%', left: '89%', size: 118, dur: 8.0, delay: 0.6 },
  { id: 'squirtle', top: '70%', left: '91%', size: 120, dur: 7.6, delay: 2.0 },
  { id: 'gengar', top: '6%', left: '54%', size: 96, dur: 10.0, delay: 0.4 },
  { id: 'eevee', top: '85%', left: '42%', size: 92, dur: 8.4, delay: 1.6 },
  { id: 'snorlax', top: '46%', left: '95%', size: 128, dur: 11.0, delay: 0.9 },
  { id: 'jigglypuff', top: '52%', left: '1%', size: 88, dur: 9.4, delay: 1.1 },
  { id: 'mew', top: '34%', left: '46%', size: 80, dur: 12.0, delay: 0.3 },
];
export function PageSprites() {
  const path = usePathname() ?? '/';
  // not on the landing or the Pokédex, which have their own art, nor in the new look
  if (path === '/' || path.startsWith('/pokedex') || isRedone(path) || !clientConfig.enablePokemonArt) return null;
  return (
    <div className="ps-bg" aria-hidden>
      {FLOATERS.map((f) => (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          key={f.id}
          src={`${clientConfig.spriteHost}/gen5ani/${f.id}.gif`}
          alt=""
          decoding="async"
          loading="lazy"
          style={{ top: f.top, left: f.left, width: f.size, animationDuration: `${f.dur}s`, animationDelay: `${f.delay}s` }}
        />
      ))}
    </div>
  );
}
