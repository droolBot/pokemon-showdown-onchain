'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronDown } from 'lucide-react';
import { useSession } from '@/components/Providers';
import { prefetchRouteData } from '@/lib/clientCache';
import { apiClient } from '@/lib/api';
import { Letter } from '@/components/Logo';
import { WalletBalance } from '@/components/WalletBalance';
import './nav.css';
import { CopyAddress } from '@/components/CopyAddress';

/**
 * The top bar: three menus (Play, Cards, Launchpad) that say what each page is for, the
 * dashboard and docs, and your account on the right. Phones navigate with the bottom bar (BottomNav).
 */
type Item = { href: string; title: string; desc: string; also?: string };
const MENUS: { label: string; items: Item[]; also?: string[] }[] = [
  {
    label: 'Play',
    items: [
      { href: '/battle', title: 'Battle', desc: 'Random matches and challenges, staked in escrow' },
      { href: '/team', title: 'Team', desc: 'The six cards you fight with' },
      { href: '/friends', title: 'Friends', desc: 'Usernames, friends and direct challenges' },
    ],
  },
  {
    label: 'Cards',
    items: [
      { href: '/collection', title: 'Collection', desc: 'Every card in your wallet and how it fights' },
      { href: '/market', title: 'Market', desc: 'Buy prints and player listings, sell your own' },
      { href: '/pokedex', title: 'Pokédex', desc: 'Search 17,500 official cards' },
      { href: '/add-card', title: 'Add a card', desc: 'Preview a card’s battle profile' },
    ],
  },
  {
    label: 'Launchpad',
    also: ['/quote', '/rewards', '/security', '/launch-lab'],
    items: [
      { href: '/markets', title: 'Launches', desc: 'Every coin on the pad, with live prices', also: '/token/' },
      { href: '/launch', title: 'Launch a coin', desc: 'One transaction, with a card reserve built in' },
      { href: '/portfolio', title: 'Your coins', desc: 'The coins you hold and what they’re worth' },
      { href: '/stats', title: 'Stats', desc: 'Volume, fees and reserves across the pad' },
    ],
  },
];
const isActive = (path: string, it: Item) => path === it.href || (!!it.also && path.startsWith(it.also));
const short = (k: string) => `${k.slice(0, 4)}…${k.slice(-4)}`;

/**
 * A hover-or-click menu. Escape, a click outside or a route change closes it. The panel is
 * portaled under its button because the glass bar clips everything inside it.
 */
function Menu({ label, children, active, align = 'start', className = '' }: {
  label: React.ReactNode; children: React.ReactNode; active?: boolean; align?: 'start' | 'end'; className?: string;
}) {
  const [open, setOpen] = useState(false);
  const [at, setAt] = useState<React.CSSProperties>({});
  const root = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const timer = useRef<number>(0);
  const path = usePathname();
  useEffect(() => setOpen(false), [path]);
  useEffect(() => {
    if (!open || !root.current) return;
    const place = () => {
      const r = root.current!.getBoundingClientRect();
      setAt(align === 'end' ? { top: r.bottom + 10, right: window.innerWidth - r.right } : { top: r.bottom + 10, left: r.left - 6 });
    };
    place();
    window.addEventListener('resize', place);
    return () => window.removeEventListener('resize', place);
  }, [open, align]);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      const t = e.target as Node;
      if (!root.current?.contains(t) && !panel.current?.contains(t)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    window.addEventListener('pointerdown', onDown);
    window.addEventListener('keydown', onKey);
    return () => { window.removeEventListener('pointerdown', onDown); window.removeEventListener('keydown', onKey); };
  }, [open]);
  const hover = (v: boolean) => (e: React.PointerEvent) => {
    if (e.pointerType !== 'mouse') return;
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setOpen(v), v ? 60 : 160);
  };
  return (
    <div ref={root} className={`nv-menu ${className}`} onPointerEnter={hover(true)} onPointerLeave={hover(false)}>
      <button type="button" className={`navlink nv-trigger${active ? ' active' : ''}`} aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        {label} <ChevronDown size={14} aria-hidden className="nv-chev" />
      </button>
      {open && createPortal(
        <div ref={panel} className={`nv-panel is-${align}`} role="menu" style={at} onPointerEnter={hover(true)} onPointerLeave={hover(false)}>
          {children}
        </div>,
        document.body,
      )}
    </div>
  );
}

function MenuItem({ it, signedIn }: { it: Item; signedIn: boolean }) {
  const path = usePathname();
  return (
    <Link
      href={it.href}
      role="menuitem"
      className={`nv-item${isActive(path, it) ? ' is-on' : ''}`}
      onMouseEnter={() => prefetchRouteData(it.href, signedIn)}
      onFocus={() => prefetchRouteData(it.href, signedIn)}
    >
      <strong>{it.title}</strong>
      {it.desc && <span>{it.desc}</span>}
    </Link>
  );
}

export function NavBar() {
  const { signedIn, signOut, pubkey } = useSession();
  const pathname = usePathname();
  const [name, setName] = useState<string | null>(); // undefined: not known yet
  // signedIn comes from localStorage, unknown during SSR: render auth controls after mount only
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  useEffect(() => {
    setName(undefined);
    if (signedIn) apiClient.getProfile().then((p) => setName(p.username)).catch(() => setName(null));
    const renamed = (e: Event) => setName((e as CustomEvent<string | null>).detail);
    window.addEventListener('username', renamed);
    return () => window.removeEventListener('username', renamed);
  }, [signedIn, pubkey]);

  const home = mounted && signedIn ? '/dashboard' : '/';
  const who = name ?? (name === null && pubkey ? short(pubkey) : '');

  return (
    <>
      <svg className="nav-glass-defs" aria-hidden width="0" height="0">
        <defs>
          <filter id="nav-liquid-glass" x="-15%" y="-40%" width="130%" height="180%" colorInterpolationFilters="sRGB">
            <feTurbulence type="fractalNoise" baseFrequency="0.007 0.011" numOctaves="2" seed="4" result="noise">
              <animate
                attributeName="baseFrequency"
                dur="16s"
                values="0.007 0.011;0.010 0.008;0.006 0.013;0.007 0.011"
                repeatCount="indefinite"
              />
            </feTurbulence>
            <feDisplacementMap in="SourceGraphic" in2="noise" scale="5" xChannelSelector="R" yChannelSelector="G" />
          </filter>
        </defs>
      </svg>
      <nav className="nav" aria-label="Main">
        <Link href={home} className="brand">
          <Letter height={29} />
          <span>
            Pokémon Showdown <span className="brand-chain">Onchain</span>
          </span>
        </Link>

        <div className="nv-links">
          {mounted && signedIn && (
            <Link href="/dashboard" className={`navlink${pathname === '/dashboard' ? ' active' : ''}`}>Dashboard</Link>
          )}
          {MENUS.map((m) => (
            <Menu key={m.label} label={m.label} active={m.items.some((it) => isActive(pathname, it)) || m.also?.some((p) => pathname.startsWith(p))}>
              {m.items.map((it) => <MenuItem key={it.href} it={it} signedIn={signedIn} />)}
            </Menu>
          ))}
          <Link href="/docs" className={`navlink${pathname.startsWith('/docs') ? ' active' : ''}`}>Docs</Link>
        </div>

        <span className="spacer" />
        <div className="nv-account">
          <WalletBalance />
          {mounted && (signedIn ? (
            <Menu
              align="end"
              className="nv-me"
              active={pathname === '/settings'}
              label={<><span className="avatar sm" aria-hidden>{who.slice(0, 1).toUpperCase()}</span><span className="sr-only">Your account</span><span className="nv-who">{who}</span></>}
            >
              <div className="nv-me-head">
                <strong>{who}</strong>
                {pubkey && <CopyAddress address={pubkey} />}
              </div>
              <MenuItem it={{ href: '/dashboard', title: 'Dashboard', desc: '' }} signedIn />
              <MenuItem it={{ href: '/settings', title: 'Settings', desc: '' }} signedIn />
              <button type="button" role="menuitem" className="nv-item nv-signout" onClick={signOut}><strong>Sign out</strong></button>
            </Menu>
          ) : (
            <Link href="/login" className="btn accent sm">Sign in</Link>
          ))}
        </div>

        {/* phones: no menu button (the bottom bar has More); just who you are, or Sign in */}
        {mounted && (signedIn ? (
          <Link href="/dashboard" className="nv-mobile nv-mobile-me" aria-label="Your dashboard">
            <span className="avatar sm" aria-hidden>{who.slice(0, 1).toUpperCase()}</span>
          </Link>
        ) : (
          <Link href="/login" className="btn accent nv-mobile">Sign in</Link>
        ))}
      </nav>
    </>
  );
}
