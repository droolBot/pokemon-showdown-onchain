'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import {
  BarChart3, BookOpen, CirclePlus, Coins, FileText, Grid3x3, Home, LayoutGrid, LogIn, LogOut, Rocket,
  Settings, Shield, ShoppingBag, Users, UserPlus, Wallet, type LucideIcon,
} from 'lucide-react';
import { useSession } from '@/components/Providers';
import { prefetchRouteData } from '@/lib/clientCache';
import { Pokeball } from '@/components/Pokeball';
import './nav.css';

/**
 * Phones and tablets navigate from here only: four places people go most, and More for
 * everything else (a sheet of tiles, grouped like the desktop menus). No second menu up top.
 */
const MORE: { h: string; items: [href: string, label: string, Icon: LucideIcon][] }[] = [
  { h: 'Play', items: [['/team', 'Team', Users], ['/friends', 'Friends', UserPlus], ['/pokedex', 'Pokédex', BookOpen], ['/add-card', 'Add a card', CirclePlus]] },
  { h: 'Launchpad', items: [['/markets', 'Launches', Coins], ['/launch', 'Launch a coin', Rocket], ['/portfolio', 'Your coins', Wallet], ['/stats', 'Stats', BarChart3], ['/quote', 'Quote', Grid3x3], ['/rewards', 'Trading fees', FileText]] },
  { h: 'Help', items: [['/docs', 'Docs', BookOpen], ['/security', 'Security', Shield], ['/settings', 'Settings', Settings]] },
];

export function BottomNav() {
  const pathname = usePathname();
  const { signedIn, signOut } = useSession();
  const [mounted, setMounted] = useState(false); // signedIn is browser-only; keep SSR and first render equal
  const [more, setMore] = useState(false);
  useEffect(() => setMounted(true), []);
  useEffect(() => setMore(false), [pathname]);
  useEffect(() => {
    if (!more) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setMore(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [more]);
  const home = mounted && signedIn ? '/dashboard' : '/';
  const inMore = MORE.some((g) => g.items.some(([href]) => pathname === href || pathname.startsWith(`${href}/`)));

  const tabs = [
    { href: home, label: 'Home', icon: Home },
    { href: '/collection', label: 'Cards', icon: LayoutGrid },
    { href: '/battle', label: 'Battle', icon: null },
    { href: '/market', label: 'Market', icon: ShoppingBag },
  ];

  return (
    <>
      {more && (
        <>
          <div className="bn-backdrop" onClick={() => setMore(false)} aria-hidden />
          <div className="bn-sheet" role="dialog" aria-label="More">
            {MORE.map((g) => (
              <section key={g.h}>
                <p>{g.h}</p>
                <div className="bn-tiles">
                  {g.items.map(([href, label, Icon]) => (
                    <Link key={href} href={href} className={pathname === href ? 'is-on' : undefined}>
                      <Icon size={20} aria-hidden />
                      <span>{label}</span>
                    </Link>
                  ))}
                </div>
              </section>
            ))}
            {mounted && (signedIn ? (
              <button type="button" className="bn-account" onClick={() => { setMore(false); signOut(); }}><LogOut size={18} aria-hidden /> Sign out</button>
            ) : (
              <Link href="/login" className="bn-account"><LogIn size={18} aria-hidden /> Sign in</Link>
            ))}
          </div>
        </>
      )}
      <nav className="bottom-nav" aria-label="Main navigation">
        {tabs.map((item) => {
          const active = pathname === item.href;
          const Icon = item.icon;
          return (
            <Link
              key={item.label}
              href={item.href}
              prefetch
              onMouseEnter={() => prefetchRouteData(item.href, signedIn)}
              onFocus={() => prefetchRouteData(item.href, signedIn)}
              className={`bottom-nav-link ${active ? 'active' : ''} ${Icon ? '' : 'highlight'}`}
              aria-current={active ? 'page' : undefined}
            >
              {Icon ? <Icon size={20} strokeWidth={2.2} aria-hidden /> : <Pokeball size={22} spin={active} />}
              <span>{item.label}</span>
            </Link>
          );
        })}
        <button
          type="button"
          className={`bottom-nav-link ${more || inMore ? 'active' : ''}`}
          aria-expanded={more}
          onClick={() => setMore((m) => !m)}
        >
          <Grid3x3 size={20} strokeWidth={2.2} aria-hidden />
          <span>More</span>
        </button>
      </nav>
    </>
  );
}
