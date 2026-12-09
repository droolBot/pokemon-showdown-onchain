'use client';

import { useEffect, useState } from 'react';
import { PadFrame, fmtMoney, fmtQuote, fmtUsd } from '@/components/pad/PadChrome';
import { PAD_ON_DEVNET, QUOTE_SYMBOL } from '@/lib/launch/cluster';

type Board = {
  configSet?: boolean;
  config?: string | null;
  quoteMint?: string;
  treasury?: string;
  sv151Usd?: number | null;
  totals?: { count: number; volume24hUsd: number | null; tvlUsd: number | null; volume24hQuote?: number | null; tvlQuote?: number; feesQuote: number };
  markets?: { migrated: boolean; curveProgress: number | null }[];
  indexNote?: string | null;
  error?: string;
};

export default function StatsPage() {
  const [board, setBoard] = useState<Board | null>(null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    fetch('/api/launch/board')
      .then((r) => r.json())
      .then((body: Board) => setBoard(body))
      .catch(() => setErr('Stats are unavailable.'));
  }, []);
  const markets = board?.markets ?? [];
  const graduated = markets.filter((m) => m.migrated).length;
  const filling = markets.filter((m) => !m.migrated && (m.curveProgress ?? 0) > 0).length;
  return (
    <PadFrame kicker="■ STATS" title="Pad stats" lede={`Counts from pools this app can read on ${PAD_ON_DEVNET ? 'devnet' : 'mainnet'}.`}>
      {err && <p className="ow-empty">{err}</p>}
      {board?.indexNote && <p className="ow-empty">{board.indexNote}</p>}
      {!board && !err && <p className="ow-empty">Loading stats…</p>}
      {board && (
        <>
          <div className="pad-stats">
            <div className="pad-stat"><span>Markets</span><strong>{board.totals?.count ?? 0}</strong><small>{graduated} graduated · {filling} trading</small></div>
            <div className="pad-stat"><span>24h volume</span><strong>{fmtMoney(board.totals?.volume24hUsd, board.totals?.volume24hQuote)}</strong><small>{board.totals?.volume24hQuote == null ? 'Shown on each coin page' : 'Indexed trades'}</small></div>
            <div className="pad-stat"><span>Value locked</span><strong>{fmtMoney(board.totals?.tvlUsd, board.totals?.tvlQuote)}</strong><small>Quote reserves</small></div>
            <div className="pad-stat"><span>Fees</span><strong>{fmtQuote(board.totals?.feesQuote)}</strong><small>{QUOTE_SYMBOL} unclaimed</small></div>
            {PAD_ON_DEVNET ? (
              <div className="pad-stat"><span>Quote</span><strong>Test SOL</strong><small>Devnet · no dollar price</small></div>
            ) : (
              <div className="pad-stat"><span>{QUOTE_SYMBOL}</span><strong>{fmtUsd(board.sv151Usd)}</strong><small>Jupiter print</small></div>
            )}
            <div className="pad-stat"><span>Launches</span><strong>{board.configSet ? 'Open' : 'Soon'}</strong><small>{board.configSet ? 'Pools live' : 'Not open yet'}</small></div>
          </div>
          <p className="pad-note">Source: Meteora DBC accounts for the shared config, plus launches saved by this app. Volume only includes trades the RPC returned.</p>
        </>
      )}
    </PadFrame>
  );
}
