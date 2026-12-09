'use client';

import Link from 'next/link';
import { QUOTE_SYMBOL } from '@/lib/launch/cluster';
import { usePathname } from 'next/navigation';
// Every pad page renders through PadFrame and uses .ow-empty/.ow-form/… from
// here; only /launch imported it, so direct visits to /markets etc. were unstyled.
import '@/app/launch/launch.css';

export const PAD_LINKS = [
  { href: '/markets', label: 'Markets' },
  { href: '/quote', label: 'Quote' },
  { href: '/launch', label: 'Launch' },
  { href: '/rewards', label: 'Rewards' },
  { href: '/portfolio', label: 'Portfolio' },
  { href: '/stats', label: 'Stats' },
  { href: '/docs', label: 'Docs' },
  { href: '/security', label: 'Security' },
];

function active(pathname: string, href: string): boolean {
  if (href === '/markets') return pathname === '/markets' || pathname.startsWith('/token/');
  if (href === '/quote') return pathname === '/quote' || pathname.startsWith('/quote/');
  if (href === '/docs') return pathname === '/docs';
  return pathname === href;
}

export function PadNav() {
  const pathname = usePathname() ?? '';
  return (
    <nav className="pad-nav" aria-label="Launchpad">
      {PAD_LINKS.map((l) => (
        <Link key={l.href} href={l.href} className={`pad-nav-link ${active(pathname, l.href) ? 'active' : ''}`}>
          {l.label}
        </Link>
      ))}
    </nav>
  );
}

export function PadFrame({
  kicker,
  title,
  lede,
  children,
}: {
  kicker: string;
  title: string;
  lede?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="ow ow-launch pad">
      <div className="ow-wrap">
        <PadNav />
        <header className="ow-sec-head pad-head">
          <span className="ow-sec-kicker">{kicker}</span>
          <h1 className="ow-h2">{title}</h1>
          {lede ? <p className="pad-lede">{lede}</p> : null}
        </header>
        {children}
      </div>
    </div>
  );
}

export function fmtUsd(n: number | null | undefined): string {
  if (n == null || !Number.isFinite(n)) return '—';
  if (Math.abs(n) >= 1_000_000) return `$${(n / 1_000_000).toFixed(2)}M`;
  if (Math.abs(n) >= 1_000) return `$${(n / 1_000).toFixed(2)}k`;
  if (Math.abs(n) >= 1) return `$${n.toFixed(2)}`;
  return `$${n.toPrecision(3)}`;
}

export function fmtQuote(n: number | null | undefined): string {
  if (n == null || !Number.isFinite(n)) return '—';
  if (Math.abs(n) >= 1000) return n.toLocaleString(undefined, { maximumFractionDigits: 2 });
  if (Math.abs(n) >= 1) return n.toFixed(4);
  return n.toPrecision(4);
}

/** Dollars when there is a USD print (mainnet SV151), otherwise the quote amount itself. */
export function fmtMoney(usd: number | null | undefined, quote: number | null | undefined): string {
  if (usd != null && Number.isFinite(usd)) return fmtUsd(usd);
  return quote != null && Number.isFinite(quote) ? `${fmtQuote(quote)} ${QUOTE_SYMBOL}` : '—';
}

export function fmtPct(n: number | null | undefined): string {
  if (n == null || !Number.isFinite(n)) return '—';
  const sign = n > 0 ? '+' : '';
  return `${sign}${n.toFixed(2)}%`;
}

export function shortKey(value: string): string {
  if (value.length < 12) return value;
  return `${value.slice(0, 4)}…${value.slice(-4)}`;
}
