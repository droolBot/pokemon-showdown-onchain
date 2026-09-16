'use client';

import { useEffect, useState } from 'react';
import { PoolCard, type PoolSummary } from './PoolCard';

/**
 * Live SV151-quoted DBC pools, fetched from `/api/launch/pools`. Empty-state is
 * expected on devnet (no SV151 substitute deployed) — the page still demos the
 * rest of the launchpad.
 */
export function PoolList() {
  const [pools, setPools] = useState<PoolSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    fetch('/api/launch/pools')
      .then(async (r) => {
        if (!r.ok) throw new Error(`pools → ${r.status}`);
        const data = (await r.json()) as { pools: PoolSummary[] };
        if (alive) setPools(data.pools);
      })
      .catch((e) => {
        if (alive) {
          setPools([]);
          setError(e instanceof Error ? e.message : 'failed to load pools');
        }
      });
    return () => {
      alive = false;
    };
  }, []);

  return (
    <section id="pools" className="ow-sec">
      <div className="ow-sec-head">
        <span className="ow-sec-kicker">■ POOLS</span>
        <h2 className="ow-h2">Live SV151 pools</h2>
        <span className="ow-rule" />
      </div>
      {pools === null && <p className="ow-mech-status">Loading pools…</p>}
      {pools !== null && pools.length === 0 && (
        <p className="ow-mech-status">
          No SV151-quoted DBC pools indexed yet{error ? ` (${error})` : ''}. Open any mechanic page and use its DBC launch form.
        </p>
      )}
      {pools && pools.length > 0 && (
        <div className="ow-pools">
          {pools.map((p) => <PoolCard key={p.pool} pool={p} />)}
        </div>
      )}
    </section>
  );
}
