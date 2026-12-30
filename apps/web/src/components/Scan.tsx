'use client';

import { useState, type ComponentProps } from 'react';
import { scan } from '@/lib/cardLook';

/**
 * A card's scan, always sharp. One our image proxy won't take is loaded from where it lives; a card
 * with no picture shows its name on a blank one. The small scan stands in while a large one loads.
 */
export function Scan({ url, w = 480, className = 'scan', alt, style, ...rest }: { url: string | null | undefined; w?: 480 | 720; alt: string } & Omit<ComponentProps<'img'>, 'src'>) {
  const [direct, setDirect] = useState(false);
  if (!url) return <span className="scan-none">{alt}</span>;
  // eslint-disable-next-line @next/next/no-img-element
  return <img loading="lazy" {...rest} className={className} alt={alt} style={w === 720 ? { ...style, backgroundImage: `url("${scan(url, 480)}")`, backgroundSize: 'cover' } : style} src={direct ? url : scan(url, w)} width={733} height={1024} onError={direct ? undefined : () => setDirect(true)} />;
}
