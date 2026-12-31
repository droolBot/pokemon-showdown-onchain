'use client';

import { useEffect, useState } from 'react';
import { useWallet } from '@solana/wallet-adapter-react';
import { Transaction } from '@solana/web3.js';
import { CopyAddress } from '@/components/CopyAddress';
import { useSession } from '@/components/Providers';
import { CardName } from '@/components/CardName';
import { Scan } from '@/components/Scan';
import { Button, EmptyState } from '@/components/ui';
import { PriceChart } from '@/components/pad/PriceChart';
import { Curve, PadFrame, Stat, fmtPct, fmtQuote, fmtUsd, shortKey } from '@/components/pad/PadChrome';
import { PAD_ON_DEVNET, QUOTE_SYMBOL, solscanUrl } from '@/lib/launch/cluster';
import { txError } from '@/lib/txError';

/** Dollar figure with the quote amount beside it; quote only on devnet (test SOL has no price). */
function Money({ usd, quote }: { usd: number | null; quote: number | null }) {
  if (usd == null) return <>{fmtQuote(quote)} {QUOTE_SYMBOL}</>;
  return <>{fmtUsd(usd)} <small>{fmtQuote(quote)} {QUOTE_SYMBOL}</small></>;
}

function TradePanel({ mint, symbol, onTraded }: { mint: string; symbol: string; onTraded: () => void }) {
  const { publicKey, signTransaction } = useWallet();
  const { signedIn } = useSession();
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
      setMsg({ ok: true, text: `Done. You got about ${got}.`, sig: sent.signature });
      setAmount('');
      onTraded();
    } catch (e) {
      setMsg({ ok: false, text: txError(e) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="pad-trade panel" aria-label={`Trade ${symbol}`}>
      <div className="segmented" role="group" aria-label="Buy or sell">
        {(['buy', 'sell'] as const).map((s) => (
          <button key={s} type="button" aria-pressed={side === s} className={side === s ? `on ${s === 'buy' ? 'up' : 'down'}` : ''} onClick={() => setSide(s)}>
            {s === 'buy' ? 'Buy' : 'Sell'}
          </button>
        ))}
      </div>
      <div className="field">
        <label htmlFor="pad-amount">{side === 'buy' ? `Spend (${QUOTE_SYMBOL})` : `Sell (${symbol})`}</label>
        <input id="pad-amount" className="input" inputMode="decimal" autoComplete="off" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder={side === 'buy' ? '0.1' : '100000'} />
      </div>
      {publicKey || signedIn ? (
        <Button type="button" size="xl" block onClick={trade} disabled={busy || !amount.trim()}>
          {busy ? 'Confirm in wallet…' : side === 'buy' ? `Buy ${symbol}` : `Sell ${symbol}`}
        </Button>
      ) : (
        <Button href={`/login?next=${encodeURIComponent(`/token/${mint}`)}`} size="xl" block>Sign in to trade</Button>
      )}
      {msg && (
        <p className={`alert ${msg.ok ? 'good' : 'danger'}`} role="status">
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
      <h2>Backed by {r.cards.length} {r.target} card{r.cards.length === 1 ? '' : 's'}</h2>
      <p className="muted">
        {r.feeSharePct}% of the fees this coin earns go into its reserve. Whenever the reserve can afford one, it buys the
        cheapest {r.target} card on the {where} and locks it in the reserve wallet, so the coin stays backed by cards.
        {PAD_ON_DEVNET && ' Devnet test: test SOL and test cards, not physical ones.'}
      </p>
      <dl className="pad-figs is-3">
        <div><dt>Saved</dt><dd>{fmtQuote(r.saved)} {QUOTE_SYMBOL}{r.savedSol > 0 ? ` + ${r.savedSol.toFixed(3)} SOL` : ''}</dd></div>
        <div><dt>Cards held</dt><dd>{r.cards.length}</dd></div>
        <div>
          <dt>Next buy</dt>
          <dd>{r.next ? `${r.next.priceSol.toFixed(3)} SOL` : r.nextLoading ? 'Checking listings…' : `No ${r.target} card listed right now`}</dd>
        </div>
      </dl>
      {(r.cards.length > 0 || r.next) && (
        <ul className="pad-shelf">
          {r.cards.map((c) => (
            <li key={c.mint}>
              <Scan url={c.image} alt={c.image ? '' : c.name} />
              <b><CardName>{c.name}</CardName></b>
              <small>
                {c.priceSol.toFixed(3)} SOL
                {c.signature && <a href={solscanUrl('tx', c.signature)} target="_blank" rel="noreferrer">buy tx</a>}
              </small>
            </li>
          ))}
          {r.next && (
            <li className="is-next">
              <a href={nextHref} target={PAD_ON_DEVNET ? undefined : '_blank'} rel="noreferrer">
                <Scan url={r.next.image} alt={r.next.image ? '' : r.next.name} />
                <b>{r.next.name}</b>
                <small>Next buy, {r.next.priceSol.toFixed(3)} SOL</small>
              </a>
            </li>
          )}
        </ul>
      )}
      <p className="pad-note">
        {r.lastNote}{' '}
        {r.wallet && <a href={solscanUrl('account', r.wallet)} target="_blank" rel="noreferrer">Reserve wallet on Solscan</a>}
      </p>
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
      <PadFrame
        title="Not listed"
        head={<EmptyState title="Not listed" description="This mint is not a launch on this pad." actions={<Button href="/markets" variant="secondary">Back to markets</Button>} />}
      >{null}</PadFrame>
    );
  }

  const progress = coin?.migrated ? 1 : coin?.curveProgress ?? 0;

  return (
    <PadFrame
      title="Loading coin"
      head={coin && (
        <header className="pad-coin-head">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {coin.image ? <img src={coin.image} alt="" width={76} height={76} /> : <span className="pad-avatar" aria-hidden>{coin.symbol.slice(0, 2)}</span>}
          <div>
            <h1>{coin.name}</h1>
            <p><b>{coin.symbol}</b> {coin.description || `Paired with ${QUOTE_SYMBOL} on a Meteora bonding curve.`}</p>
          </div>
        </header>
      )}
    >
      {err && <p className="alert danger" role="alert">{err}</p>}
      {!coin && !err && <div className="pad-wait" role="status" aria-label="Loading coin"><i className="skeleton" /><i className="skeleton is-tall" /></div>}
      {coin && (
        <>
          <div className="pad-figs">
            <Stat label="Price" value={<Money usd={coin.priceUsd} quote={coin.priceQuote} />} />
            <Stat label="Market cap" value={<Money usd={coin.marketCapUsd} quote={coin.marketCapQuote} />} />
            <Stat label="24h volume" value={<Money usd={coin.volume24hUsd} quote={coin.volume24hQuote} />} />
            <Stat label="Curve" value={coin.migrated ? 'Graduated' : fmtPct(progress * 100).replace('+', '')} note={<Curve filled={progress} label="Progress to migration" />} />
          </div>
          <div className="pad-coin">
            <div className="pad-coin-main">
              <PriceChart points={coin.spark} label={`${coin.symbol} price in ${QUOTE_SYMBOL}`} />
              {reserve && <ReservePanel r={reserve} />}
              <section className="pad-trades">
                <h2>Trades</h2>
                {coin.trades.length === 0 ? (
                  <p className="muted">No indexed trades yet. The tape fills as swaps land on the pool.</p>
                ) : (
                  <div className="pad-scroll">
                    <table className="pad-table">
                      <thead>
                        <tr><th>Time</th><th>Side</th><th>{QUOTE_SYMBOL}</th><th>Tokens</th><th>Price</th></tr>
                      </thead>
                      <tbody>
                        {coin.trades.map((t) => (
                          <tr key={t.sig}>
                            <td><a href={solscanUrl('tx', t.sig)} target="_blank" rel="noreferrer">{t.ts ? new Date(t.ts).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : 'View tx'}</a></td>
                            <td className={t.side === 'buy' ? 'up' : 'down'}>{t.side === 'buy' ? 'Buy' : 'Sell'}</td>
                            <td>{fmtQuote(t.quoteUi)}</td>
                            <td>{fmtQuote(t.baseUi)}</td>
                            <td>{fmtQuote(t.price)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            </div>
            <aside className="pad-coin-side">
              {!coin.migrated && <TradePanel mint={coin.mint} symbol={coin.symbol} onTraded={() => setTick((t) => t + 1)} />}
              <section className="pad-about">
                <p className="pad-note">
                  {coin.migrated
                    ? 'The curve is full. Migration to Meteora DAMM v2 is the next step.'
                    : 'Share of the bonding curve filled so far. Graduation market cap is fixed on the shared PoolConfig.'}
                </p>
                <dl className="facts">
                  <div><dt>Paired with</dt><dd>{QUOTE_SYMBOL}{PAD_ON_DEVNET ? ' (devnet)' : ''}</dd></div>
                  <div><dt>Quote in pool</dt><dd>{fmtQuote(coin.quoteReserveUi)} {QUOTE_SYMBOL}</dd></div>
                  <div><dt>Creator</dt><dd><CopyAddress address={coin.creator} /></dd></div>
                  <div><dt>Mint</dt><dd><CopyAddress address={coin.mint} /></dd></div>
                </dl>
                <p className="pad-links">
                  <a href={solscanUrl('token', coin.mint)} target="_blank" rel="noreferrer">Mint on Solscan</a>
                  <a href={solscanUrl('account', coin.pool)} target="_blank" rel="noreferrer">Pool</a>
                  {coin.website && <a href={coin.website} target="_blank" rel="noreferrer">Website</a>}
                  {coin.twitter && <a href={coin.twitter} target="_blank" rel="noreferrer">X</a>}
                  {coin.telegram && <a href={coin.telegram} target="_blank" rel="noreferrer">Telegram</a>}
                </p>
              </section>
              <section className="pad-holders">
                <h2>Largest accounts</h2>
                {coin.holdersTop.length === 0 ? (
                  <p className="muted">Holder list is empty until the mint has token accounts.</p>
                ) : (
                  <dl className="facts">
                    {coin.holdersTop.map((h) => (
                      <div key={h.address}><dt><a className="mono" href={solscanUrl('account', h.address)} target="_blank" rel="noreferrer">{shortKey(h.address)}</a></dt><dd>{fmtQuote(h.uiAmount)}</dd></div>
                    ))}
                  </dl>
                )}
              </section>
            </aside>
          </div>
        </>
      )}
    </PadFrame>
  );
}
