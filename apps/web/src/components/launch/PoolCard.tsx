'use client';

import { Icon } from '@/components/Icon';

/** A single SV151-quoted DBC pool surfaced in the list. */
export interface PoolSummary {
  baseMint: string;
  config: string;
  pool: string;
  name: string;
  symbol: string;
  quoteReserve: string | null;
  migrationQuoteThreshold: string | null;
  migrated: boolean;
  uri?: string;
}

export function PoolCard({ pool }: { pool: PoolSummary }) {
  const gradPct =
    pool.migrationQuoteThreshold && pool.quoteReserve
      ? Math.min(100, (Number(pool.quoteReserve) / Number(pool.migrationQuoteThreshold)) * 100)
      : 0;
  return (
    <article className={`ow-pool ${pool.migrated ? 'graduated' : ''}`}>
      <header className="ow-pool-head">
        <span className="ow-pool-sym">{pool.symbol}</span>
        <h3 className="ow-pool-name">{pool.name}</h3>
        {pool.migrated ? (
          <span className="ow-badge blue">★ GRADUATED</span>
        ) : (
          <span className="ow-badge green">DBC LIVE</span>
        )}
      </header>
      <div className="ow-pool-bar">
        <div className="ow-pool-fill" style={{ width: `${gradPct}%` }} />
      </div>
      <div className="ow-pool-meta">
        <span>graduation: {gradPct.toFixed(1)}%</span>
        <span>base: {pool.baseMint.slice(0, 4)}…{pool.baseMint.slice(-4)}</span>
      </div>
      <div className="ow-pool-actions">
        <a className="ow-btn ow-btn-ghost" href={`https://migrator.meteora.ag/?pool=${pool.pool}`} target="_blank" rel="noreferrer">
          <Icon name="link" size={14} /> Migrator
        </a>
      </div>
    </article>
  );
}
