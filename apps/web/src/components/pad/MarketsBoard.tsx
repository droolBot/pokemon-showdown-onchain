'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import { Sparkline } from '@/components/Sparkline';
import { Button, EmptyState } from '@/components/ui';
import { Curve, PadFrame, Stat, fmtMoney as money, fmtPct, fmtQuote, shortKey } from '@/components/pad/PadChrome';
import { QUOTE_SYMBOL } from '@/lib/launch/cluster';

type Market = {
  mint: string;
  name: string;
  symbol: string;
  image: string;
  createdAt: string;
  priceUsd: number | null;
  priceQuote: number | null;
  marketCapUsd: number | null;
  marketCapQuote: number | null;
  curveProgress: number | null;
  migrated: boolean;
  volume24hUsd: number | null;
  volume24hQuote: number | null;
  spark: number[];
};

type Board = {
  configSet?: boolean;
  message?: string;
  sv151Usd?: number | null;
  markets?: Market[];
  totals?: { count: number; volume24hUsd: number | null; tvlUsd: number | null; volume24hQuote?: number | null; tvlQuote?: number; feesQuote: number };
  indexNote?: string | null;
  error?: string;
  initialMarketCap?: number;
  migrationMarketCap?: number;
};

type Tab = 'all' | 'new' | 'graduating' | 'graduated';
type Sort = 'new' | 'volume' | 'mcap-desc' | 'mcap-asc' | 'progress';

export function MarketsBoard() {
  const [board, setBoard] = useState<Board | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>('all');
  const [sort, setSort] = useState<Sort>('new');
  const [q, setQ] = useState('');
  const [page, setPage] = useState(0);
  const [pageSize, setPageSize] = useState(10);
  const router = useRouter();

  useEffect(() => {
    let live = true;
    const load = () => {
      fetch('/api/launch/board')
        .then((r) => r.json())
        .then((body: Board) => {
          if (live) setBoard(body);
        })
        .catch(() => {
          if (live) setErr('Market overview is unavailable.');
        });
    };
    load();
    const id = setInterval(load, 30_000);
    return () => {
      live = false;
      clearInterval(id);
    };
  }, []);

  const rows = useMemo(() => {
    const all = board?.markets ?? [];
    const query = q.trim().toLowerCase();
    let list = all.filter((m) => {
      if (tab === 'graduated') return m.migrated;
      if (tab === 'graduating') return !m.migrated && (m.curveProgress ?? 0) >= 0.5;
      if (tab === 'new') return !m.migrated;
      return true;
    });
    if (query) {
      list = list.filter((m) =>
        `${m.name} ${m.symbol} ${m.mint}`.toLowerCase().includes(query),
      );
    }
    const sorted = [...list];
    sorted.sort((a, b) => {
      // every coin shares one quote, so quote amounts sort the same as dollars and exist on devnet too
      if (sort === 'volume') return (b.volume24hQuote ?? -1) - (a.volume24hQuote ?? -1);
      if (sort === 'mcap-desc') return (b.marketCapQuote ?? -1) - (a.marketCapQuote ?? -1);
      if (sort === 'mcap-asc') return (a.marketCapQuote ?? Infinity) - (b.marketCapQuote ?? Infinity);
      if (sort === 'progress') return (b.curveProgress ?? -1) - (a.curveProgress ?? -1);
      return Date.parse(b.createdAt) - Date.parse(a.createdAt);
    });
    return sorted;
  }, [board, tab, sort, q]);

  const pages = Math.max(1, Math.ceil(rows.length / pageSize));
  const slice = rows.slice(page * pageSize, page * pageSize + pageSize);
  const totals = board?.totals;

  return (
    <PadFrame
      title="Markets"
      lede={`Coins launched against ${QUOTE_SYMBOL}. Search, sort, and see which curves are filling.`}
    >
      {board && board.configSet === false && (
        <p className="alert">
          Launches aren&apos;t open yet. Coins will show up here as soon as the first pool goes live.
        </p>
      )}
      {board?.indexNote && <p className="alert">{board.indexNote}</p>}
      {err && <p className="alert danger" role="alert">{err}</p>}

      <div className="pad-figs">
        <Stat label="Markets" value={totals ? String(totals.count) : '—'} note={`${QUOTE_SYMBOL} pairs`} />
        <Stat label="24h volume" value={money(totals?.volume24hUsd, totals?.volume24hQuote)} note="From indexed trades" />
        <Stat label="Value locked" value={money(totals?.tvlUsd, totals?.tvlQuote)} note="Quote sitting in curves" />
        <Stat label="Fees on pools" value={fmtQuote(totals?.feesQuote)} note={`${QUOTE_SYMBOL}, unclaimed`} />
      </div>

      <div className="pad-tools">
        <div className="segmented" role="group" aria-label="Filter markets">
          {([
            ['all', 'All'],
            ['new', 'New'],
            ['graduating', 'Graduating'],
            ['graduated', 'Graduated'],
          ] as const).map(([id, label]) => (
            <button key={id} type="button" className={tab === id ? 'on' : ''} aria-pressed={tab === id} onClick={() => { setTab(id); setPage(0); }}>
              {label}
            </button>
          ))}
        </div>
        <input
          className="input"
          type="search"
          aria-label="Search markets"
          value={q}
          onChange={(e) => { setQ(e.target.value); setPage(0); }}
          placeholder="Search name, ticker, or mint"
        />
        <select className="select" aria-label="Sort markets" value={sort} onChange={(e) => setSort(e.target.value as Sort)}>
          <option value="new">Newest</option>
          <option value="volume">Highest volume</option>
          <option value="mcap-desc">Highest market cap</option>
          <option value="mcap-asc">Lowest market cap</option>
          <option value="progress">Closest to migration</option>
        </select>
      </div>

      {!board && !err && <div className="pad-wait" role="status" aria-label="Loading markets">{[0, 1, 2].map((i) => <i key={i} className="skeleton" />)}</div>}
      {board && rows.length === 0 && (
        <EmptyState
          title={q ? 'No markets match that search' : 'No launches yet'}
          description={q ? undefined : `Be the first to launch a coin against ${QUOTE_SYMBOL}.`}
          actions={<Button href="/launch">Launch a coin</Button>}
        />
      )}

      {slice.length > 0 && (
        <div className="pad-scroll">
          <table className="pad-table pad-markets">
            <thead>
              <tr>
                <th>Market</th>
                <th>Chart</th>
                <th>Price</th>
                <th>Market cap</th>
                <th>24h volume</th>
                <th>Curve</th>
              </tr>
            </thead>
            <tbody>
              {slice.map((m) => {
                const progress = m.migrated ? 1 : m.curveProgress ?? 0;
                return (
                  <tr key={m.mint} onClick={(e) => { if (!(e.target as HTMLElement).closest('a')) router.push(`/token/${m.mint}`); }}>
                    <td>
                      <Link href={`/token/${m.mint}`} className="pad-id">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        {m.image ? <img src={m.image} alt="" width={44} height={44} /> : <span className="pad-avatar" aria-hidden>{m.symbol.slice(0, 2)}</span>}
                        <span>
                          <b>{m.symbol}</b>
                          <small>{m.name} <span className="mono">{shortKey(m.mint)}</span></small>
                        </span>
                      </Link>
                    </td>
                    <td><Sparkline data={m.spark} width={120} height={36} /></td>
                    <td>{money(m.priceUsd, m.priceQuote)}</td>
                    <td>{money(m.marketCapUsd, m.marketCapQuote)}</td>
                    <td>{money(m.volume24hUsd, m.volume24hQuote)}</td>
                    <td>
                      <Curve filled={progress} label={m.migrated ? 'Graduated' : 'Bonding curve'} />
                      <small>{m.migrated ? 'Graduated' : fmtPct((m.curveProgress ?? 0) * 100).replace('+', '')}</small>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {rows.length > 10 && (
        <div className="pad-pager">
          <span>Showing {slice.length} of {rows.length}</span>
          <label>
            Rows
            <select className="select" value={pageSize} onChange={(e) => { setPageSize(Number(e.target.value)); setPage(0); }}>
              <option value={10}>10</option>
              <option value={20}>20</option>
              <option value={50}>50</option>
            </select>
          </label>
          <Button variant="secondary" type="button" disabled={page === 0} onClick={() => setPage((p) => p - 1)}>Previous</Button>
          <Button variant="secondary" type="button" disabled={page + 1 >= pages} onClick={() => setPage((p) => p + 1)}>Next</Button>
        </div>
      )}
    </PadFrame>
  );
}
