'use client';

import Link from 'next/link';
import { useEffect, useRef, type ReactNode } from 'react';
import { usePathname } from 'next/navigation';
import { PageHero } from '@/components/ui';
import '@/app/launch/launch.css';

export * from '@/lib/launch/format';

export const PAD_LINKS = [
  { href: '/markets', label: 'Markets' },
  { href: '/quote', label: 'Quote' },
  { href: '/launch', label: 'Launch' },
  { href: '/rewards', label: 'Rewards' },
  { href: '/portfolio', label: 'Portfolio' },
  { href: '/stats', label: 'Stats' },
  { href: '/docs/launchpad/overview', label: 'Docs' },
  { href: '/security', label: 'Security' },
];

function active(pathname: string, href: string): boolean {
  if (href === '/markets') return pathname === '/markets' || pathname.startsWith('/token/');
  if (href === '/quote') return pathname === '/quote' || pathname.startsWith('/quote/');
  if (href.startsWith('/docs')) return pathname.startsWith('/docs/launchpad');
  return pathname === href;
}

export function PadNav() {
  const pathname = usePathname() ?? '';
  const nav = useRef<HTMLElement>(null);
  // on a phone the row scrolls sideways: start with the page you are on in view
  useEffect(() => {
    const on = nav.current?.querySelector<HTMLElement>('[aria-current]');
    if (on) nav.current!.scrollLeft = on.offsetLeft - 60;
  }, [pathname]);
  return (
    <nav className="pad-nav" aria-label="Launchpad" ref={nav}>
      {PAD_LINKS.map((l) => (
        <Link key={l.href} href={l.href} aria-current={active(pathname, l.href) ? 'page' : undefined}>{l.label}</Link>
      ))}
    </nav>
  );
}

/** A launchpad page: its own links, then what the page is. `head` replaces the title for a page with a richer one. */
export function PadFrame({ title, lede, head, children }: { title: string; lede?: string; head?: ReactNode; children: ReactNode }) {
  return (
    <div className="pad">
      <PadNav />
      {head ?? <PageHero title={title} subtitle={lede} />}
      {children}
    </div>
  );
}

/** One number at the top of a page: how much, what it is, and where it comes from. */
export function Stat({ label, value, note }: { label: string; value: ReactNode; note?: ReactNode }) {
  return (
    <div>
      <b>{value}</b>
      <span>{label}</span>
      {note && <small>{note}</small>}
    </div>
  );
}

/** How full a coin's bonding curve is. */
export function Curve({ filled, label }: { filled: number; label: string }) {
  return <div className="pad-curve" title={label}><span style={{ width: `${Math.round(filled * 100)}%` }} /></div>;
}
