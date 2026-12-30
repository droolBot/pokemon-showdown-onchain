'use client';

import { CopyAddress } from '@/components/CopyAddress';
import { Curve } from '@/components/pad/PadChrome';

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
    <article className="panel lab-pool">
      <header>
        <h3>{pool.name}</h3>
        <span className={`badge ${pool.migrated ? 'accent' : 'good'}`}>{pool.migrated ? 'Graduated' : 'DBC live'}</span>
      </header>
      <Curve filled={gradPct / 100} label="Graduation" />
      <dl className="facts">
        <div><dt>Ticker</dt><dd>{pool.symbol}</dd></div>
        <div><dt>Graduation</dt><dd>{gradPct.toFixed(1)}%</dd></div>
        <div><dt>Base</dt><dd><CopyAddress address={pool.baseMint} /></dd></div>
      </dl>
      <a className="btn" href={`https://migrator.meteora.ag/?pool=${pool.pool}`} target="_blank" rel="noreferrer">Migrator</a>
    </article>
  );
}
