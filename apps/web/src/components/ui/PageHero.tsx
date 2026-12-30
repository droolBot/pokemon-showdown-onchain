import type { ReactNode } from 'react';

/** The top of a page: what it is, a line on what it is for, and what you can do from here. */
export function PageHero({ title, subtitle, stats, actions }: {
  title: string;
  subtitle?: ReactNode;
  stats?: { label: string; value: string }[];
  actions?: ReactNode;
}) {
  return (
    <header className="page-hero">
      <div className="page-hero-say">
        <h1>{title}</h1>
        {subtitle && <p>{subtitle}</p>}
      </div>
      {stats && stats.length > 0 && (
        <div className="page-hero-stats">
          {stats.map((s) => <div key={s.label} className="page-hero-stat"><b>{s.value}</b><span>{s.label}</span></div>)}
        </div>
      )}
      {actions && <div className="page-hero-actions">{actions}</div>}
    </header>
  );
}
