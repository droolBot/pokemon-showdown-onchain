'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { Sparkline } from '@/components/Sparkline';
import { PadFrame, fmtMoney as money, fmtPct, fmtQuote, shortKey } from '@/components/pad/PadChrome';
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
      kicker={`■ ${QUOTE_SYMBOL} PAD`}
      title="Markets"
      lede={`Coins launched against ${QUOTE_SYMBOL}. Search, sort, and see which curves are filling.`}
    >
      {board && board.configSet === false && (
        <p className="ow-empty">
          Launches aren&apos;t open yet — coins will show up here as soon as the first pool goes live.
        </p>
      )}
      {board?.indexNote && <p className="ow-empty">{board.indexNote}</p>}
      {err && <p className="ow-empty">{err}</p>}

      <div className="pad-stats">
        <Stat label="Markets" value={totals ? String(totals.count) : '—'} note={`${QUOTE_SYMBOL} pairs`} />
        <Stat label="24h volume" value={money(totals?.volume24hUsd, totals?.volume24hQuote)} note="From indexed trades" />
        <Stat label="Value locked" value={money(totals?.tvlUsd, totals?.tvlQuote)} note="Quote sitting in curves" />
        <Stat label="Fees on pools" value={fmtQuote(totals?.feesQuote)} note={`${QUOTE_SYMBOL}, unclaimed`} />
      </div>

      <div className="pad-toolbar">
        <div className="pad-tabs" role="tablist" aria-label="Filter markets">
          {([
            ['all', 'All'],
            ['new', 'New'],
            ['graduating', 'Graduating'],
            ['graduated', 'Graduated'],
          ] as const).map(([id, label]) => (
            <button key={id} type="button" className={tab === id ? 'active' : ''} onClick={() => { setTab(id); setPage(0); }}>
              {label}
            </button>
          ))}
        </div>
        <label className="pad-search">
          <span className="sr-only">Search markets</span>
          <input
            value={q}
            onChange={(e) => { setQ(e.target.value); setPage(0); }}
            placeholder="Search name, ticker, or mint"
          />
        </label>
        <label className="pad-sort">
          <span className="sr-only">Sort markets</span>
          <select value={sort} onChange={(e) => setSort(e.target.value as Sort)}>
            <option value="new">Newest</option>
            <option value="volume">Highest volume</option>
            <option value="mcap-desc">Highest market cap</option>
            <option value="mcap-asc">Lowest market cap</option>
            <option value="progress">Closest to migration</option>
          </select>
        </label>
      </div>

      {!board && !err && <p className="ow-empty">Loading markets…</p>}
      {board && rows.length === 0 && (
        <p className="ow-empty">
          {q ? 'No markets match that search.' : `No launches yet. Be the first to launch a coin against ${QUOTE_SYMBOL}.`}
          {' '}
          <Link href="/launch">Launch a coin</Link>
        </p>
      )}

      {slice.length > 0 && (
        <div className="pad-table-scroll">
          <table className="pad-table">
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
                  <tr key={m.mint}>
                    <td>
                      <Link href={`/token/${m.mint}`} className="pad-id">
                        {m.image ? <img src={m.image} alt="" width={36} height={36} /> : <span className="pad-avatar">{m.symbol.slice(0, 2)}</span>}
                        <span>
                          <b>{m.symbol}</b>
                          <small>{m.name} · {shortKey(m.mint)}</small>
                        </span>
                      </Link>
                    </td>
                    <td><Sparkline data={m.spark} width={120} height={36} /></td>
                    <td>{money(m.priceUsd, m.priceQuote)}</td>
                    <td>{money(m.marketCapUsd, m.marketCapQuote)}</td>
                    <td>{money(m.volume24hUsd, m.volume24hQuote)}</td>
                    <td>
                      <div className="pad-curve" title={m.migrated ? 'Graduated' : 'Bonding curve'}>
                        <span style={{ width: `${Math.round(progress * 100)}%` }} />
                      </div>
                      <small>{m.migrated ? 'Graduated' : fmtPct((m.curveProgress ?? 0) * 100).replace('+', '')}</small>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {rows.length > 0 && (
        <div className="pad-pager">
          <span>Showing {slice.length} of {rows.length}</span>
          <label>
            Rows
            <select value={pageSize} onChange={(e) => { setPageSize(Number(e.target.value)); setPage(0); }}>
              <option value={10}>10</option>
              <option value={20}>20</option>
              <option value={50}>50</option>
            </select>
          </label>
          <button type="button" className="ow-btn ow-btn-ghost" disabled={page === 0} onClick={() => setPage((p) => p - 1)}>Previous</button>
          <button type="button" className="ow-btn ow-btn-ghost" disabled={page + 1 >= pages} onClick={() => setPage((p) => p + 1)}>Next</button>
        </div>
      )}
    </PadFrame>
  );
}

function Stat({ label, value, note }: { label: string; value: string; note: string }) {
  return (
    <div className="pad-stat">
      <span>{label}</span>
      <strong>{value}</strong>
      <small>{note}</small>
    </div>
  );
}
