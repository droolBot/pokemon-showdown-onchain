'use client';

import { useState, type ComponentProps } from 'react';
import { iconSprite, monSprite, spriteFeet } from '@/lib/battle';
import { clientConfig } from '@/lib/clientConfig';

/**
 * A Pokémon's battle sprite, from the front or the back; `small` is the still one, for lists. Its size in
 * sprite pixels goes into --w and --h once it is here (and the empty rows under its feet into --feet), so a
 * stylesheet can draw it at a whole number of screen pixels each. A sprite that doesn't move gets `is-still`, to be given a little life.
 */
export function Fighter({ species, back = false, small = false, alt = '', className = '', onLoad, ...rest }: { species: string; back?: boolean; small?: boolean } & ComponentProps<'img'>) {
  const sources = [small ? '' : monSprite(species, back), iconSprite(species)].filter(Boolean), [at, setAt] = useState(0), src = sources[at];
  if (!clientConfig.enablePokemonArt || !src) return null;
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img {...rest} src={src} alt={alt} draggable={false} className={`fighter${src.endsWith('.png') ? ' is-still' : ''} ${className}`} style={{ ['--feet' as string]: spriteFeet(src) }}
      onLoad={(e) => { const im = e.currentTarget, at = im.closest<HTMLElement>('.stands') ?? im; at.style.setProperty('--w', `${im.naturalWidth}`); at.style.setProperty('--h', `${im.naturalHeight}`); onLoad?.(e); }} onError={() => setAt(at + 1)} />
  );
}
