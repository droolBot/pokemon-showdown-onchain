'use client';

import Link from 'next/link';
import { Fragment, type MouseEvent } from 'react';
import gsap from 'gsap';
import { cardImage } from './cards';

/**
 * "Also inside": one row per page, after React Bits' FlowingMenu. Hovering a row slides an
 * ink band in from the edge the pointer came through, carrying a marquee of the page's name
 * and two real cards; it leaves through the edge the pointer leaves by. Touch screens just
 * get the rows. The band sits under pointer-events: none, so the row stays one link. Card
 * images use the stage's URLs (720 wide), so on desktop they come from cache; lazy + clipped,
 * so phones never fetch them.
 */

export type IndexItem = { href: string; name: string; desc: string; meta: string; cards: readonly [string, string] };

// -101 = the top edge is nearer, 101 = the bottom one
const side = (e: MouseEvent<HTMLElement>) => {
  const r = e.currentTarget.getBoundingClientRect();
  return e.clientY - r.top < r.height / 2 ? -101 : 101;
};

function slide(e: MouseEvent<HTMLElement>, entering: boolean) {
  const y = side(e);
  const band = e.currentTarget.querySelector('.ii-band');
  const inner = e.currentTarget.querySelector('.ii-band-in');
  const tl = gsap.timeline({ defaults: { duration: 0.6, ease: 'expo.out', overwrite: 'auto' } });
  // y: 0 clears the px offset GSAP parses from the CSS start position (translateY(101%))
  if (entering) tl.set(band, { y: 0, yPercent: y }).set(inner, { yPercent: -y }).to([band, inner], { yPercent: 0 });
  else tl.to(band, { yPercent: y }, 0).to(inner, { yPercent: -y }, 0);
}

export function InkIndex({ items }: { items: readonly IndexItem[] }) {
  return (
    <ul className="ii-list">
      {items.map((it) => (
        <li key={it.href} className="ii-row" onMouseEnter={(e) => slide(e, true)} onMouseLeave={(e) => slide(e, false)}>
          <Link href={it.href}>
            <span className="ii-name">{it.name}</span>
            <span className="ii-desc">{it.desc}</span>
            <span className="ii-meta">{it.meta}</span>
          </Link>
          <div className="ii-band" aria-hidden>
            <div className="ii-band-in">
              <div className="ii-track">
                {[0, 1, 2, 3, 4, 5, 6, 7].map((k) => ( /* 8: each half of the loop is wider than the row */
                  <Fragment key={k}>
                    <span>{it.name}</span>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={cardImage(it.cards[k % 2]!)} alt="" loading="lazy" decoding="async" />
                  </Fragment>
                ))}
              </div>
            </div>
          </div>
        </li>
      ))}
    </ul>
  );
}
