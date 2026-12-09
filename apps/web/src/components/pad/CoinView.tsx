'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { PriceChart } from '@/components/pad/PriceChart';
import { PadFrame, fmtPct, fmtQuote, fmtUsd, shortKey } from '@/components/pad/PadChrome';

type Trade = { sig: string; ts: number; side: 'buy' | 'sell'; quoteUi: number; baseUi: number; price: number };

type Coin = {
  mint: string;
  pool: string;
  name: string;
  symbol: string;
  description: string;
  image: string;
  website?: string;
  twitter?: string;
  telegram?: string;
  creator: string;
  priceQuote: number | null;
  priceUsd: number | null;
  marketCapQuote: number | null;
  marketCapUsd: number | null;
  curveProgress: number | null;
  migrated: boolean;
  quoteReserveUi: number | null;
  volume24hQuote: number;
  volume24hUsd: number | null;
  spark: number[];
  trades: Trade[];
  holdersTop: { address: string; uiAmount: number }[];
  signature?: string;
};

type ReserveCardView = { mint: string; name: string; image: string; priceSol: number; signature?: string; at?: string };
type Reserve = {
  target: string;
  feeSharePct: number;
  wallet: string | null;
  savedSv151: number;
  savedSol: number;
  cards: ReserveCardView[];
  next: ReserveCardView | null;
  nextLoading: boolean;
  lastNote: string | null;
};

function ReservePanel({ r }: { r: Reserve }) {
  return (
    <section className="pad-reserve">
      <h2 className="pad-sub">Card reserve · {r.target}</h2>
      <p className="pad-note">
        {r.feeSharePct}% of the fees this coin earns auto-buy the cheapest graded {r.target} card listed on Magic Eden
        (Collector Crypt). Bought cards stay locked in the reserve.
      </p>
      <dl>
        <div><dt>Saved</dt><dd>{fmtQuote(r.savedSv151)} SV151{r.savedSol > 0 ? ` + ${r.savedSol.toFixed(3)} SOL` : ''}</dd></div>
        <div><dt>Cards held</dt><dd>{r.cards.length}</dd></div>
        <div>
          <dt>Next buy</dt>
          <dd>{r.next ? `${r.next.priceSol.toFixed(3)} SOL` : r.nextLoading ? 'Checking listings…' : `No ${r.target} card listed right now`}</dd>
        </div>
      </dl>
      {r.next && (
        <a className="pad-reserve-next" href={`https://magiceden.io/item-details/${r.next.mint}`} target="_blank" rel="noreferrer">
          {r.next.image && <img src={r.next.image} alt="" width={48} height={66} loading="lazy" />}
          <span>{r.next.name}</span>
        </a>
      )}
      {r.lastNote && <p className="pad-note">{r.lastNote}</p>}
      {r.cards.length > 0 && (
        <ul className="pad-reserve-cards">
          {r.cards.map((c) => (
            <li key={c.mint}>
              {c.image && <img src={c.image} alt="" width={72} height={100} loading="lazy" />}
              <span>{c.name}</span>
              <small>
                {c.priceSol.toFixed(3)} SOL ·{' '}
                <a href={`https://solscan.io/tx/${c.signature}`} target="_blank" rel="noreferrer">buy tx</a>
              </small>
            </li>
          ))}
        </ul>
      )}
      {r.wallet && (
        <p className="pad-links">
          <a href={`https://solscan.io/account/${r.wallet}`} target="_blank" rel="noreferrer">Reserve wallet on Solscan</a>
        </p>
      )}
    </section>
  );
}

export function CoinView({ mint }: { mint: string }) {
  const [coin, setCoin] = useState<Coin | null>(null);
  const [reserve, setReserve] = useState<Reserve | null>(null);
  const [missing, setMissing] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    const load = () => {
      fetch(`/api/launch/coin/${mint}`)
        .then(async (r) => {
          if (r.status === 404) {
            if (live) setMissing(true);
            return null;
          }
          if (!r.ok) throw new Error('coin unavailable');
          return r.json() as Promise<{ coin: Coin; reserve: Reserve | null }>;
        })
        .then((body) => {
          if (live && body?.coin) {
            setCoin(body.coin);
            setReserve(body.reserve);
            setMissing(false);
          }
        })
        .catch(() => {
          if (live) setErr('This coin could not be loaded.');
        });
    };
    load();
    const id = setInterval(load, 20_000);
    return () => {
      live = false;
      clearInterval(id);
    };
  }, [mint]);

  if (missing) {
    return (
      <PadFrame kicker="■ COIN" title="Not listed">
        <p className="ow-empty">
          This mint is not a launch on the SV151 pad. <Link href="/markets">Back to markets</Link>
        </p>
      </PadFrame>
    );
  }

  const progress = coin?.migrated ? 1 : coin?.curveProgress ?? 0;

  return (
    <PadFrame kicker="■ COIN" title={coin ? `${coin.name} · ${coin.symbol}` : 'Loading coin'} lede={coin?.description || 'Paired with SV151 on a Meteora bonding curve.'}>
      {err && <p className="ow-empty">{err}</p>}
      {!coin && !err && <p className="ow-empty">Loading coin…</p>}
      {coin && (
        <div className="pad-coin">
          <div className="pad-coin-main">
            <div className="pad-coin-id">
              {coin.image ? <img src={coin.image} alt="" width={64} height={64} /> : <span className="pad-avatar lg">{coin.symbol.slice(0, 2)}</span>}
              <div>
                <b>{coin.symbol}</b>
                <small>Quote · SV151</small>
              </div>
            </div>
            <PriceChart points={coin.spark} label={`${coin.symbol} price in SV151`} />
            {reserve && <ReservePanel r={reserve} />}
            <h2 className="pad-sub">Trades</h2>
            {coin.trades.length === 0 ? (
              <p className="ow-empty">No indexed trades yet. The tape fills as swaps land on the pool.</p>
            ) : (
              <div className="pad-table-scroll">
                <table className="pad-table">
                  <thead>
                    <tr><th>Time</th><th>Side</th><th>SV151</th><th>Tokens</th><th>Price</th></tr>
                  </thead>
                  <tbody>
                    {coin.trades.map((t) => (
                      <tr key={t.sig}>
                        <td>{t.ts ? new Date(t.ts).toLocaleString() : '—'}</td>
                        <td className={t.side === 'buy' ? 'pad-up' : 'pad-down'}>{t.side}</td>
                        <td>{fmtQuote(t.quoteUi)}</td>
                        <td>{fmtQuote(t.baseUi)}</td>
                        <td>{fmtQuote(t.price)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
          <aside className="pad-coin-side">
            <dl>
              <div><dt>Price</dt><dd>{fmtUsd(coin.priceUsd)} <small>{fmtQuote(coin.priceQuote)} SV151</small></dd></div>
              <div><dt>Market cap</dt><dd>{fmtUsd(coin.marketCapUsd)} <small>{fmtQuote(coin.marketCapQuote)} SV151</small></dd></div>
              <div><dt>24h volume</dt><dd>{fmtUsd(coin.volume24hUsd)} <small>{fmtQuote(coin.volume24hQuote)} SV151</small></dd></div>
              <div><dt>Curve</dt><dd>{coin.migrated ? 'Graduated' : fmtPct(progress * 100)}</dd></div>
            </dl>
            <div className="pad-curve tall" title="Progress to migration">
              <span style={{ width: `${Math.round(progress * 100)}%` }} />
            </div>
            <p className="pad-note">
              {coin.migrated
                ? 'The curve is full. Migration to Meteora DAMM v2 is the next step.'
                : 'Share of the bonding curve filled so far. Graduation market cap is fixed on the shared PoolConfig.'}
            </p>
            <p className="pad-note">Quote in pool: {fmtQuote(coin.quoteReserveUi)} SV151</p>
            <p className="pad-note">Creator {shortKey(coin.creator)}</p>
            <p className="pad-note">Mint {shortKey(coin.mint)}</p>
            <p className="pad-links">
              <a href={`https://solscan.io/token/${coin.mint}`} target="_blank" rel="noreferrer">Mint on Solscan</a>
              <a href={`https://solscan.io/account/${coin.pool}`} target="_blank" rel="noreferrer">Pool</a>
              {coin.website && <a href={coin.website} target="_blank" rel="noreferrer">Website</a>}
              {coin.twitter && <a href={coin.twitter} target="_blank" rel="noreferrer">X</a>}
              {coin.telegram && <a href={coin.telegram} target="_blank" rel="noreferrer">Telegram</a>}
            </p>
            <h2 className="pad-sub">Largest accounts</h2>
            {coin.holdersTop.length === 0 ? (
              <p className="ow-empty">Holder list is empty until the mint has token accounts.</p>
            ) : (
              <ul className="pad-holders">
                {coin.holdersTop.map((h) => (
                  <li key={h.address}><span>{shortKey(h.address)}</span><b>{fmtQuote(h.uiAmount)}</b></li>
                ))}
              </ul>
            )}
          </aside>
        </div>
      )}
    </PadFrame>
  );
}
