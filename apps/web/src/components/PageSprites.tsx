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
const name = (id: string) => id.replace(/\d+$/, (n) => ` ${n}`).replace(/^./, (c) => c.toUpperCase());

export function PageSprites() {
  const path = usePathname() ?? '/';
  // the landing and the full-width Pokédex have no side margins to stand in
  if (path === '/' || path.startsWith('/pokedex') || !clientConfig.enablePokemonArt) return null;
  const hit = PAIRS.find(([p]) => path === p || path.startsWith(`${p}/`));
  const [left, right] = hit ? [hit[1], hit[2]] : DEFAULT;
  return (
    <>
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
    </>
  );
}
