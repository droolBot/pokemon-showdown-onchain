'use client';

import { usePathname } from 'next/navigation';
import { clientConfig } from '@/lib/clientConfig';
import './page-sprites.css';

/**
 * Two Pokémon that keep you company on every page but the landing and the Pokédex: one in each side margin,
 * hovering over their own ink shadow and facing the page. Each page has its own pair. They
 * live only in the margins (wide screens), so they never cover anything; point at one and it
 * hops and says its name.
 */
const PAIRS: [prefix: string, left: string, right: string][] = [
  ['/dashboard', 'pikachu', 'eevee'],
  ['/battle', 'charizard', 'lucario'],
  ['/team', 'bulbasaur', 'squirtle'],
  ['/collection', 'eevee', 'snorlax'],
  ['/market', 'meowth', 'porygon'],
  ['/friends', 'jigglypuff', 'togepi'],
  ['/add-card', 'ditto', 'smeargle'],
  ['/docs', 'alakazam', 'psyduck'],
  ['/settings', 'magnemite', 'porygon'],
  ['/login', 'pikachu', 'charmander'],
  ['/launch-lab', 'abra', 'kadabra'],
  ['/launch', 'dragonite', 'pidgeot'],
  ['/markets', 'dragonite', 'pidgeot'],
  ['/token', 'dragonite', 'pidgeot'],
  ['/portfolio', 'meowth', 'persian'],
  ['/stats', 'dragonite', 'pidgeot'],
  ['/quote', 'dragonite', 'pidgeot'],
  ['/rewards', 'meowth', 'persian'],
  ['/security', 'magnemite', 'porygon'],
];
const DEFAULT: [string, string] = ['pikachu', 'bulbasaur'];
const name = (id: string) => id.replace(/\d+$/, (n) => ` ${n}`).replace(/^./, (c) => c.toUpperCase());

export function PageSprites() {
  const path = usePathname() ?? '/';
  // the landing and the full-width Pokédex have no side margins to stand in
  if (path === '/' || path.startsWith('/pokedex') || !clientConfig.enablePokemonArt) return null;
  const hit = PAIRS.find(([p]) => path === p || path.startsWith(`${p}/`));
  const [left, right] = hit ? [hit[1], hit[2]] : DEFAULT;
  return (
    <div className="ps" aria-hidden>
      {[left, right].map((id, i) => (
        <figure key={`${path}-${i}`} className={`ps-mon is-${i ? 'right' : 'left'}`} style={{ '--d': `${i * -1.7}s` } as React.CSSProperties}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={`${clientConfig.spriteHost}/gen5ani/${id}.gif`} alt="" decoding="async" />
          <figcaption>{name(id)}</figcaption>
          <i className="ps-shadow" />
        </figure>
      ))}
    </div>
  );
}
