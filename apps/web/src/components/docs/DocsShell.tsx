'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { DOCS_NAV, DOCS_PAGES } from './nav';

/** Sidebar (tabs → groups → pages), the page's group above its title, and previous / next links. */
export function DocsShell({ children }: { children: ReactNode }) {
  const path = usePathname().replace(/\/$/, '') || '/docs';
  const i = DOCS_PAGES.findIndex((p) => p.href === path);
  const page = DOCS_PAGES[i];
  const tab = DOCS_NAV.find((t) => t.tab === page?.tab) ?? DOCS_NAV[0];
  const prev = i > 0 ? DOCS_PAGES[i - 1] : undefined;
  const next = i >= 0 && i < DOCS_PAGES.length - 1 ? DOCS_PAGES[i + 1] : undefined;

  const nav = (
    <nav className="dx-nav" aria-label="Docs">
      <div className="dx-tabs">
        {DOCS_NAV.map((t) => (
          <Link key={t.tab} href={t.groups[0].pages[0][0]} className={t === tab ? 'on' : undefined}>{t.tab}</Link>
        ))}
      </div>
      {tab.groups.map((g) => (
        <div key={g.group} className="dx-group">
          <p>{g.group}</p>
          {g.pages.map(([href, title]) => (
            <Link key={href} href={href} aria-current={href === path ? 'page' : undefined}>{title}</Link>
          ))}
        </div>
      ))}
    </nav>
  );

  return (
    <div className="dx">
      <aside className="dx-side">{nav}</aside>
      <details className="dx-mobile-nav">
        <summary>{page ? `${page.group} · ${page.title}` : 'Docs'}</summary>
        {nav}
      </details>
      <div className="dx-main">
        {page && <p className="dx-eyebrow">{page.group}</p>}
        <article className="dx-prose">{children}</article>
        <div className="dx-pager">
          {prev ? <Link href={prev.href}><ChevronLeft size={16} aria-hidden /> {prev.title}</Link> : <span />}
          {next && <Link href={next.href} className="is-next">{next.title} <ChevronRight size={16} aria-hidden /></Link>}
        </div>
      </div>
    </div>
  );
}
