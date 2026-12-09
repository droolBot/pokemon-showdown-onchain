'use client';

import { useEffect, useState } from 'react';
import { PadFrame, fmtQuote, fmtUsd } from '@/components/pad/PadChrome';
import { QUOTE_SYMBOL } from '@/lib/launch/cluster';

type Board = {
  totals?: { feesQuote: number; count: number };
  sv151Usd?: number | null;
  initialMarketCap?: number;
  migrationMarketCap?: number;
};

export default function RewardsPage() {
  const [board, setBoard] = useState<Board | null>(null);
  useEffect(() => {
    fetch('/api/launch/board').then((r) => r.json()).then(setBoard).catch(() => setBoard(null));
  }, []);
  const fees = board?.totals?.feesQuote ?? null;
  const usd = fees != null && board?.sv151Usd != null ? fees * board.sv151Usd : null;
  return (
    <PadFrame
      kicker="■ REWARDS"
      title="Trading fees"
      lede="Fees on this pad follow the shared PoolConfig. They are not a commodity payout."
    >
      <div className="pad-stats">
        <div className="pad-stat"><span>Unclaimed fees</span><strong>{fmtQuote(fees)}</strong><small>{QUOTE_SYMBOL} on pools</small></div>
        <div className="pad-stat"><span>USD estimate</span><strong>{fmtUsd(usd)}</strong><small>At the latest {QUOTE_SYMBOL} print</small></div>
        <div className="pad-stat"><span>Markets</span><strong>{board?.totals?.count ?? '—'}</strong><small>Sharing one config</small></div>
      </div>
      <section className="pad-prose">
        <h2>Where a swap fee goes</h2>
        <p>The curve starts at 4% and steps down toward 2.5%. Dynamic fee is on. The creator trading-fee share is 0, so the partner fee claimer — the treasury — receives the DBC trading fee.</p>
        <ul>
          <li>Holders — no automatic on-chain split on this config</li>
          <li>Creator — 0% of the DBC trading fee</li>
          <li>Treasury fee claimer — 100% of the partner trading fee</li>
          <li>Liquidity — 50% partner locked and 50% creator locked at migration</li>
        </ul>
        <h2>Payout history</h2>
        <p className="ow-empty">No holder payouts yet. This config does not push a timed holder distribution. Fees stay with the treasury fee claimer until someone claims them.</p>
        <h2>Your wallet</h2>
        <p>Connect on the portfolio page to see coins you hold. A claim button is not shown, because there is nothing to claim from a holder epoch.</p>
      </section>
    </PadFrame>
  );
}
