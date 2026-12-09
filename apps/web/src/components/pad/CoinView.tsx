'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useWallet } from '@solana/wallet-adapter-react';
import { Transaction } from '@solana/web3.js';
import { PriceChart } from '@/components/pad/PriceChart';
import { PadFrame, fmtPct, fmtQuote, fmtUsd, shortKey } from '@/components/pad/PadChrome';
import { PAD_ON_DEVNET, QUOTE_SYMBOL, solscanUrl } from '@/lib/launch/cluster';

/** Dollar figure with the quote amount beside it; quote only on devnet (test SOL has no price). */
function Money({ usd, quote }: { usd: number | null; quote: number | null }) {
  if (usd == null) return <>{fmtQuote(quote)} {QUOTE_SYMBOL}</>;
  return <>{fmtUsd(usd)} <small>{fmtQuote(quote)} {QUOTE_SYMBOL}</small></>;
}

function TradePanel({ mint, symbol, onTraded }: { mint: string; symbol: string; onTraded: () => void }) {
  const { publicKey, signTransaction } = useWallet();
  const [side, setSide] = useState<'buy' | 'sell'>('buy');
  const [amount, setAmount] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string; sig?: string } | null>(null);

  const trade = async () => {
    setMsg(null);
    if (!publicKey || !signTransaction) {
      setMsg({ ok: false, text: 'Connect a wallet first.' });
      return;
    }
    setBusy(true);
    try {
      const post = async (body: object) => {
        const r = await fetch('/api/launch/swap', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ mint, ...body }),
        });
        const json = (await r.json()) as { error?: string; tx?: string; outUi?: number; signature?: string };
        if (!r.ok) throw new Error(json.error || 'swap failed');
        return json;
      };
      const built = await post({ side, amount: amount.trim(), owner: publicKey.toBase58() });
      const signed = await signTransaction(Transaction.from(Buffer.from(built.tx!, 'base64')));
      const sent = await post({ signedTx: Buffer.from(signed.serialize()).toString('base64') });
      const got = side === 'buy' ? `${fmtQuote(built.outUi)} ${symbol}` : `${fmtQuote(built.outUi)} ${QUOTE_SYMBOL}`;
      setMsg({ ok: true, text: `Done — about ${got}.`, sig: sent.signature });
      setAmount('');
      onTraded();
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : 'swap failed' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="pad-trade">
      <div className="pad-trade-tabs" role="tablist">
        {(['buy', 'sell'] as const).map((s) => (
          <button key={s} type="button" role="tab" aria-selected={side === s} className={side === s ? 'on' : ''} onClick={() => setSide(s)}>
            {s === 'buy' ? 'Buy' : 'Sell'}
          </button>
        ))}
      </div>
      <label className="ow-field">
        <span>{side === 'buy' ? `Spend (${QUOTE_SYMBOL})` : `Sell (${symbol})`}</span>
        <input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder={side === 'buy' ? '0.1' : '100000'} />
      </label>
      <button type="button" className={`ow-btn ${side === 'buy' ? 'ow-btn-blue' : 'ow-btn-red'}`} onClick={trade} disabled={busy || !amount.trim()}>
        {busy ? 'Confirm in wallet…' : side === 'buy' ? `Buy ${symbol}` : `Sell ${symbol}`}
      </button>
      {msg && (
        <p className={msg.ok ? 'pad-note' : 'pad-note pad-down'}>
          {msg.text}{' '}
          {msg.sig && <a href={solscanUrl('tx', msg.sig)} target="_blank" rel="noreferrer">View tx</a>}
        </p>
      )}
      {PAD_ON_DEVNET && (
        <p className="pad-note">
          Devnet test coins — trades use free test SOL.{' '}
          <a href="https://faucet.solana.com" target="_blank" rel="noreferrer">Get test SOL</a>
        </p>
      )}
    </section>
  );
}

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
  volume24hQuote: number | null;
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
  saved: number;
  savedSol: number;
  cards: ReserveCardView[];
  next: ReserveCardView | null;
  nextLoading: boolean;
  lastNote: string | null;
};

function ReservePanel({ r }: { r: Reserve }) {
  const where = PAD_ON_DEVNET ? 'devnet card market' : 'Magic Eden (Collector Crypt)';
  const nextHref = PAD_ON_DEVNET ? `/market?q=${encodeURIComponent(r.target)}` : `https://magiceden.io/item-details/${r.next?.mint}`;
  return (
    <section className="pad-reserve">
      <h2 className="pad-sub">Backed by {r.cards.length} {r.target} card{r.cards.length === 1 ? '' : 's'}</h2>
      <p className="pad-note">
        {r.feeSharePct}% of the fees this coin earns go into its reserve. Whenever the reserve can afford one, it buys the
        cheapest {r.target} card on the {where} and locks it in the reserve wallet, so the coin stays backed by real cards.
        {PAD_ON_DEVNET && ' Devnet test: test SOL and test cards, not physical ones.'}
      </p>
      <dl>
        <div><dt>Saved</dt><dd>{fmtQuote(r.saved)} {QUOTE_SYMBOL}{r.savedSol > 0 ? ` + ${r.savedSol.toFixed(3)} SOL` : ''}</dd></div>
        <div><dt>Cards held</dt><dd>{r.cards.length}</dd></div>
        <div>
          <dt>Next buy</dt>
          <dd>{r.next ? `${r.next.priceSol.toFixed(3)} SOL` : r.nextLoading ? 'Checking listings…' : `No ${r.target} card listed right now`}</dd>
        </div>
      </dl>
      {r.next && (
        <a className="pad-reserve-next" href={nextHref} target={PAD_ON_DEVNET ? undefined : '_blank'} rel="noreferrer">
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
                {c.signature && <a href={solscanUrl('tx', c.signature)} target="_blank" rel="noreferrer">buy tx</a>}
              </small>
            </li>
          ))}
        </ul>
      )}
      {r.wallet && (
        <p className="pad-links">
          <a href={solscanUrl('account', r.wallet)} target="_blank" rel="noreferrer">Reserve wallet on Solscan</a>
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
  const [tick, setTick] = useState(0);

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
  }, [mint, tick]);

  if (missing) {
    return (
      <PadFrame kicker="■ COIN" title="Not listed">
        <p className="ow-empty">
          This mint is not a launch on this pad. <Link href="/markets">Back to markets</Link>
        </p>
      </PadFrame>
    );
  }

  const progress = coin?.migrated ? 1 : coin?.curveProgress ?? 0;

  return (
    <PadFrame kicker="■ COIN" title={coin ? `${coin.name} · ${coin.symbol}` : 'Loading coin'} lede={coin?.description || `Paired with ${QUOTE_SYMBOL} on a Meteora bonding curve.`}>
      {err && <p className="ow-empty">{err}</p>}
      {!coin && !err && <p className="ow-empty">Loading coin…</p>}
      {coin && (
        <div className="pad-coin">
          <div className="pad-coin-main">
            <div className="pad-coin-id">
              {coin.image ? <img src={coin.image} alt="" width={64} height={64} /> : <span className="pad-avatar lg">{coin.symbol.slice(0, 2)}</span>}
              <div>
                <b>{coin.symbol}</b>
                <small>Quote · {QUOTE_SYMBOL}{PAD_ON_DEVNET ? ' (devnet)' : ''}</small>
              </div>
            </div>
            <PriceChart points={coin.spark} label={`${coin.symbol} price in ${QUOTE_SYMBOL}`} />
            {reserve && <ReservePanel r={reserve} />}
            <h2 className="pad-sub">Trades</h2>
            {coin.trades.length === 0 ? (
              <p className="ow-empty">No indexed trades yet. The tape fills as swaps land on the pool.</p>
            ) : (
              <div className="pad-table-scroll">
                <table className="pad-table">
                  <thead>
                    <tr><th>Time</th><th>Side</th><th>{QUOTE_SYMBOL}</th><th>Tokens</th><th>Price</th></tr>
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
            {!coin.migrated && <TradePanel mint={coin.mint} symbol={coin.symbol} onTraded={() => setTick((t) => t + 1)} />}
            <dl>
              <div><dt>Price</dt><dd><Money usd={coin.priceUsd} quote={coin.priceQuote} /></dd></div>
              <div><dt>Market cap</dt><dd><Money usd={coin.marketCapUsd} quote={coin.marketCapQuote} /></dd></div>
              <div><dt>24h volume</dt><dd><Money usd={coin.volume24hUsd} quote={coin.volume24hQuote} /></dd></div>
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
            <p className="pad-note">Quote in pool: {fmtQuote(coin.quoteReserveUi)} {QUOTE_SYMBOL}</p>
            <p className="pad-note">Creator {shortKey(coin.creator)}</p>
            <p className="pad-note">Mint {shortKey(coin.mint)}</p>
            <p className="pad-links">
              <a href={solscanUrl('token', coin.mint)} target="_blank" rel="noreferrer">Mint on Solscan</a>
              <a href={solscanUrl('account', coin.pool)} target="_blank" rel="noreferrer">Pool</a>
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
