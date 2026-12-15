'use client';

import { usePathname } from 'next/navigation';
import { clientConfig } from '@/lib/clientConfig';
import './page-sprites.css';

/** Faint Pokémon in the side margins, never behind the content. */
const FLOATERS = [
  { id: 'pikachu', top: '13%', left: '5%', size: 116, dur: 7.0, delay: 0.0 },
  { id: 'charizard', top: '63%', left: '3%', size: 148, dur: 9.0, delay: 1.2 },
  { id: 'bulbasaur', top: '22%', left: '89%', size: 118, dur: 8.0, delay: 0.6 },
  { id: 'squirtle', top: '70%', left: '91%', size: 120, dur: 7.6, delay: 2.0 },
];
export function PageSprites() {
  const path = usePathname() ?? '/';
  // not on the landing or the Pokédex, which have their own art
  if (path === '/' || path.startsWith('/pokedex') || !clientConfig.enablePokemonArt) return null;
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
