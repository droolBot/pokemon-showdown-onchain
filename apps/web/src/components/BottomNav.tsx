'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { Coins, Home, LayoutGrid, ShoppingBag } from 'lucide-react';
import { useSession } from '@/components/Providers';
import { prefetchRouteData } from '@/lib/clientCache';
import { Pokeball } from '@/components/Pokeball';

/** Phone tab bar: the five places people go most. Everything else is in the top-right menu. */
export function BottomNav() {
  const pathname = usePathname();
  const { signedIn } = useSession();
  const [mounted, setMounted] = useState(false); // signedIn is browser-only; keep SSR and first render equal
  useEffect(() => setMounted(true), []);
  const home = mounted && signedIn ? '/dashboard' : '/';

  const items = [
    { href: home, label: 'Home', icon: Home },
    { href: '/collection', label: 'Cards', icon: LayoutGrid },
    { href: '/battle', label: 'Battle', icon: null },
    { href: '/market', label: 'Market', icon: ShoppingBag },
    { href: '/markets', label: 'Coins', icon: Coins },
  ];

  return (
    <nav className="bottom-nav" aria-label="Main navigation">
      {items.map((item) => {
        const active = pathname === item.href || (item.href === '/markets' && pathname.startsWith('/token/'));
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
    </nav>
  );
}
