'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';
import { ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react';
import { DOCS_NAV, DOCS_PAGES } from './nav';

/** The sections of the page being read, beside it on a wide screen. */
function OnThisPage({ path }: { path: string }) {
  const [heads, setHeads] = useState<{ id: string; text: string }[]>([]);
  useEffect(() => setHeads([...document.querySelectorAll('.dx-prose h2')].map((h) => ({ id: h.id, text: h.textContent ?? '' }))), [path]);
  if (heads.length < 2) return null;
  return (
    <nav className="dx-toc" aria-label="On this page">
      <p>On this page</p>
      {heads.map((h) => <a key={h.id} href={`#${h.id}`}>{h.text}</a>)}
    </nav>
  );
}

/** The menu (tabs, groups, pages), the page, and the way to the previous and next one. */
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
      <div className="dx-main">
        {/* keyed: it closes when a page is picked */}
        <details key={path} className="dx-mobile-nav">
          <summary>{page ? page.title : 'Docs'} <ChevronDown size={18} aria-hidden /></summary>
          {nav}
        </details>
        <article className="dx-prose">{children}</article>
        <div className="dx-pager">
          {prev && <Link href={prev.href}><ChevronLeft size={18} aria-hidden /> {prev.title}</Link>}
          {next && <Link href={next.href} className="is-next">{next.title} <ChevronRight size={18} aria-hidden /></Link>}
        </div>
      </div>
      <OnThisPage path={path} />
    </div>
  );
}
