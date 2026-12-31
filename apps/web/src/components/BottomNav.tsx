'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import {
  BookOpen, Calculator, ChartCandlestick, ChartColumn, CirclePlus, Coins, Ellipsis, House, Layers, LayoutGrid, LogIn, LogOut,
  Percent, Plus, Search, Settings2, ShieldCheck, Store, Users, type LucideIcon,
} from 'lucide-react';
import { useSession } from '@/components/Providers';
import { prefetchRouteData } from '@/lib/clientCache';
import { apiClient } from '@/lib/api';
import { Letter } from '@/components/Logo';
import './nav.css';

/**
 * Phones and tablets navigate from here: the four places people go most, with Battle in the middle
 * under the thumb, and More for everything else.
 */
const MORE: { h: string; items: [href: string, label: string, icon: LucideIcon][] }[] = [
  { h: 'Play', items: [['/team', 'Team', LayoutGrid], ['/friends', 'Friends', Users], ['/pokedex', 'Pokédex', Search], ['/add-card', 'Add a card', Plus]] },
  { h: 'Launchpad', items: [['/markets', 'Launches', ChartCandlestick], ['/launch', 'Launch a coin', CirclePlus], ['/portfolio', 'Your coins', Coins], ['/stats', 'Stats', ChartColumn], ['/quote', 'Quote', Calculator], ['/rewards', 'Trading fees', Percent]] },
  { h: 'Help', items: [['/docs', 'Docs', BookOpen], ['/security', 'Security', ShieldCheck], ['/settings', 'Settings', Settings2]] },
];
/** pages that belong to a tab without being it */
const CARDS = ['/collection', '/team', '/add-card'];
const inside = (path: string, href: string) => path === href || path.startsWith(`${href}/`);

/** How many challenges wait for this wallet's answer. They live five minutes, so a slow poll is enough. */
function useWaiting(pubkey: string | null, on: boolean) {
  const [n, setN] = useState(0);
  useEffect(() => {
    if (!on || !pubkey) return setN(0);
    let alive = true;
    const load = () => {
      if (document.hidden || !window.matchMedia('(max-width: 960px)').matches) return;
      apiClient.pendingChallenges().then(({ challenges }) => {
        if (!alive) return;
        setN(challenges.filter((c) => Date.parse(c.expiresAt) > Date.now()
          && !(c.challengeePubkey === pubkey ? c.challengeeAccepted : c.challengerAccepted)).length);
      }).catch(() => {});
    };
    load();
    const id = window.setInterval(load, 25_000);
    return () => { alive = false; window.clearInterval(id); };
  }, [pubkey, on]);
  return n;
}

export function BottomNav() {
  const pathname = usePathname();
  const { signedIn, signOut, pubkey } = useSession();
  const [mounted, setMounted] = useState(false); // signedIn is browser-only; keep SSR and first render equal
  const [small, setSmall] = useState(false);
  const [open, setOpen] = useState(false);
  const more = useRef<HTMLDialogElement>(null);
  const viaTab = useRef(false);
  const waiting = useWaiting(pubkey, mounted && signedIn);

  useEffect(() => setMounted(true), []);
  useEffect(() => {
    more.current?.close();
    setSmall(false);
    // a tab opens where you left it
    if (!viaTab.current) return;
    viaTab.current = false;
    const y = Number(sessionStorage.getItem(`y:${pathname}`) ?? 0);
    let tries = 0;
    let t = 0;
    const go = () => { window.scrollTo(0, y); if (window.scrollY < y - 4 && tries++ < 20) t = window.setTimeout(go, 60); };
    if (y) go();
    return () => window.clearTimeout(t);
  }, [pathname]);
  useEffect(() => {
    let last = window.scrollY;
    const onScroll = () => {
      const y = window.scrollY;
      if (Math.abs(y - last) < 10) return;
      setSmall(y > last && y > 140);
      last = y;
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const home = mounted && signedIn ? '/dashboard' : '/';
  const tabs: { href: string; label: string; Icon: LucideIcon | null; on: boolean }[] = [
    { href: home, label: 'Home', Icon: House, on: pathname === home },
    { href: '/collection', label: 'Cards', Icon: Layers, on: CARDS.includes(pathname) },
    { href: '/battle', label: 'Battle', Icon: null, on: pathname === '/battle' },
    { href: '/market', label: 'Market', Icon: Store, on: pathname === '/market' },
  ];
  const tab = (href: string) => (e: React.MouseEvent) => {
    navigator.vibrate?.(8);
    if (pathname === href) { e.preventDefault(); window.scrollTo({ top: 0, behavior: 'smooth' }); return; }
    sessionStorage.setItem(`y:${pathname}`, String(window.scrollY));
    viaTab.current = true;
  };

  return (
    <>
      <nav className={`bottom-nav${small ? ' is-small' : ''}`} aria-label="Main navigation">
        {tabs.map(({ href, label, Icon, on }) => (
          <Link key={label} href={href} prefetch onClick={tab(href)} onFocus={() => prefetchRouteData(href, signedIn)}
            className={`bn-tab${on ? ' active' : ''}`} aria-current={pathname === href ? 'page' : undefined}>
            {Icon ? <Icon size={22} strokeWidth={1.8} aria-hidden /> : <Letter height={40} />}
            {label}
            {label === 'Battle' && waiting > 0 && <b className="bn-badge">{waiting}<span className="sr-only"> {waiting === 1 ? 'challenge' : 'challenges'} waiting</span></b>}
          </Link>
        ))}
        <button type="button" className={`bn-tab${open || (!tabs.some((t) => t.on) && MORE.some((g) => g.items.some(([href]) => inside(pathname, href)))) ? ' active' : ''}`}
          aria-haspopup="dialog" aria-expanded={open} onClick={() => { navigator.vibrate?.(8); more.current?.showModal(); setOpen(true); }}>
          <Ellipsis size={22} strokeWidth={1.8} aria-hidden />
          More
        </button>
      </nav>

      <dialog ref={more} className="bn-more" aria-label="More" onClose={() => setOpen(false)}
        onClick={(e) => { if (e.target === e.currentTarget) e.currentTarget.close(); }}>
        {MORE.map((g) => (
          <section key={g.h} aria-label={g.h}>
            <h2>{g.h}</h2>
            <ul>
              {g.items.map(([href, label, Icon]) => (
                <li key={href}><Link href={href} className={inside(pathname, href) ? 'is-on' : undefined} onClick={() => more.current?.close()}><Icon size={20} strokeWidth={1.8} aria-hidden />{label}</Link></li>
              ))}
              {g.h === 'Help' && mounted && (
                <li>
                  {signedIn
                    ? <button type="button" onClick={() => { more.current?.close(); signOut(); }}><LogOut size={20} strokeWidth={1.8} aria-hidden />Sign out</button>
                    : <Link href="/login"><LogIn size={20} strokeWidth={1.8} aria-hidden />Sign in</Link>}
                </li>
              )}
            </ul>
          </section>
        ))}
        <button type="button" className="btn bn-close" onClick={() => more.current?.close()}>Close</button>
      </dialog>
    </>
  );
}
