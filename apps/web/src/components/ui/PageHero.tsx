import type { ReactNode } from 'react';
import { FadeIn } from '@/components/motion';
import { clientConfig } from '@/lib/clientConfig';

/**
 * The top of a page, as a message window: whoever runs the place (the shop clerk, Bill, Professor
 * Oak) stands beside it and the page's title is the name plate.
 */
export function PageHero({
  title,
  subtitle,
  host,
  stats,
  actions,
  banner,
}: {
  title: string;
  subtitle?: string;
  /** a Showdown trainer sprite, e.g. "clerk" */
  host?: string;
  stats?: { label: string; value: string }[];
  actions?: ReactNode;
  banner?: ReactNode;
}) {
  return (
    <FadeIn>
      <header className="page-hero">
        <div className="page-hero-row">
          {host && clientConfig.enablePokemonArt && (
            // eslint-disable-next-line @next/next/no-img-element
            <img className="page-hero-host" src={`${clientConfig.spriteHost}/trainers/${host}.png`} alt="" width={80} height={80} />
          )}
          <div className="page-hero-box">
            <h1 className="page-hero-title">{title}</h1>
            <div className="page-hero-body">
              {subtitle && <p className="page-hero-sub">{subtitle}</p>}
              {stats && stats.length > 0 && (
                <div className="page-hero-stats">
                  {stats.map((s) => (
                    <div key={s.label} className="page-hero-stat">
                      <b>{s.value}</b>
                      <span>{s.label}</span>
                    </div>
                  ))}
                </div>
              )}
              {actions && <div className="page-hero-actions">{actions}</div>}
            </div>
          </div>
        </div>
        {banner}
      </header>
    </FadeIn>
  );
}
