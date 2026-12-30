'use client';

import { useEffect, useState } from 'react';
import { PadFrame, Stat, fmtMoney, fmtQuote, fmtUsd } from '@/components/pad/PadChrome';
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
    <PadFrame title="Pad stats" lede={`Counts from pools this app can read on ${PAD_ON_DEVNET ? 'devnet' : 'mainnet'}.`}>
      {err && <p className="alert danger" role="alert">{err}</p>}
      {board?.indexNote && <p className="alert">{board.indexNote}</p>}
      {!board && !err && <div className="pad-wait" role="status" aria-label="Loading stats"><i className="skeleton is-tall" /></div>}
      {board && (
        <>
          <div className="pad-figs is-3">
            <Stat label="Markets" value={board.totals?.count ?? 0} note={`${graduated} graduated, ${filling} trading`} />
            <Stat label="24h volume" value={fmtMoney(board.totals?.volume24hUsd, board.totals?.volume24hQuote)} note={board.totals?.volume24hQuote == null ? 'Shown on each coin page' : 'Indexed trades'} />
            <Stat label="Value locked" value={fmtMoney(board.totals?.tvlUsd, board.totals?.tvlQuote)} note="Quote reserves" />
            <Stat label="Fees" value={fmtQuote(board.totals?.feesQuote)} note={`${QUOTE_SYMBOL} unclaimed`} />
            {PAD_ON_DEVNET
              ? <Stat label="Quote" value="Test SOL" note="Devnet, no dollar price" />
              : <Stat label={QUOTE_SYMBOL} value={fmtUsd(board.sv151Usd)} note="Jupiter print" />}
            <Stat label="Launches" value={board.configSet ? 'Open' : 'Soon'} note={board.configSet ? 'Pools live' : 'Not open yet'} />
          </div>
          <p className="pad-note">Source: Meteora DBC accounts for the shared config, plus launches saved by this app. Volume only includes trades the RPC returned.</p>
        </>
      )}
    </PadFrame>
  );
}
