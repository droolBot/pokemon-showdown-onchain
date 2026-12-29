'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { isRedone } from '@/components/AppShell';
import { useSession } from '@/components/Providers';
import { prefetchRouteData } from '@/lib/clientCache';
import { clientConfig } from '@/lib/clientConfig';
import './nav.css';

/**
 * Phones and tablets navigate from here only: the four places people go most, with Battle in the
 * middle under the thumb, and More for everything else (a sheet of tiles, each with its Pokémon, the
 * same one the dashboard gives it). No second menu up top.
 */
const MORE: { h: string; items: [href: string, label: string, pokemon: string][] }[] = [
  { h: 'Play', items: [['/team', 'Team', 'eevee'], ['/friends', 'Friends', 'jigglypuff'], ['/pokedex', 'Pokédex', 'porygon'], ['/add-card', 'Add a card', 'smeargle']] },
  { h: 'Launchpad', items: [['/markets', 'Launches', 'gimmighoul'], ['/launch', 'Launch a coin', 'charizard'], ['/portfolio', 'Your coins', 'gholdengo'], ['/stats', 'Stats', 'metagross'], ['/quote', 'Quote', 'chatot'], ['/rewards', 'Trading fees', 'persian']] },
  { h: 'Help', items: [['/docs', 'Docs', 'alakazam'], ['/security', 'Security', 'aegislash'], ['/settings', 'Settings', 'rotom']] },
];
/** which drawing in /art/game/nav.png */
const pic = (n: number) => ({ ['--n' as string]: n }) as React.CSSProperties;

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
    { href: home, label: 'Home', icon: 0 },
    { href: '/collection', label: 'Cards', icon: 1 },
    { href: '/battle', label: 'Battle', icon: null },
    { href: '/market', label: 'Market', icon: 2 },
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
                  {g.items.map(([href, label, pokemon]) => (
                    <Link key={href} href={href} className={pathname === href ? 'is-on' : undefined}>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={`${clientConfig.spriteHost}/${isRedone(pathname) ? 'home' : 'gen5'}/${pokemon}.png`} alt="" width={96} height={96} />
                      <span>{label}</span>
                    </Link>
                  ))}
                </div>
              </section>
            ))}
            {mounted && (signedIn ? (
              <button type="button" className="bn-account" onClick={() => { setMore(false); signOut(); }}>Sign out</button>
            ) : (
              <Link href="/login" className="bn-account">Sign in</Link>
            ))}
          </div>
        </>
      )}
      <nav className="bottom-nav" aria-label="Main navigation">
        {tabs.map((item) => {
          const active = pathname === item.href;
          return (
            <Link
              key={item.label}
              href={item.href}
              prefetch
              onMouseEnter={() => prefetchRouteData(item.href, signedIn)}
              onFocus={() => prefetchRouteData(item.href, signedIn)}
              className={`bottom-nav-link ${active ? 'active' : ''}`}
              aria-current={active ? 'page' : undefined}
            >
              {item.icon === null ? <i className="bn-ball" aria-hidden /> : <i className="bn-icon" style={pic(item.icon)} aria-hidden />}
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
          <i className="bn-icon" style={pic(3)} aria-hidden />
          <span>More</span>
        </button>
      </nav>
    </>
  );
}
