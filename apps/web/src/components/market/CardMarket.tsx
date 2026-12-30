'use client';

import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { useConnection, useWallet } from '@solana/wallet-adapter-react';
import { Transaction, type Connection } from '@solana/web3.js';
import { apiClient, type MarketSale, type Offer, type PlayerListing } from '@/lib/api';
import { LAMPORTS, MARKET_FEE_BPS, MAX_LIST_LAMPORTS, MIN_LIST_LAMPORTS, printPriceLamports, splitSale } from '@/lib/market/devnetOffers';
import { Search } from 'lucide-react';
import { Scan } from '@/components/Scan';
import { cardTitle } from '@/lib/cardLook';
import type { Receipt } from '@/components/market/PurchaseReceipt';
import './market.css';

/**
 * Wait for a signature to reach confirmed/finalized by polling status ourselves.
 * web3.js's `confirmTransaction(sig)` hard-fails after ~30s, but devnet often
 * needs longer — and the payment is usually fine. We poll tolerantly and never
 * throw on timeout (the server re-verifies on-chain before crediting); we only
 * throw if the chain reports the tx itself failed.
 */
export async function waitForConfirmation(connection: Connection, signature: string, timeoutMs = 90_000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const { value } = await connection.getSignatureStatuses([signature]);
      const s = value[0];
      if (s?.err) throw new Error('Transaction failed on-chain.');
      if (s && (s.confirmationStatus === 'confirmed' || s.confirmationStatus === 'finalized')) return;
    } catch (e) {
      if (e instanceof Error && /failed on-chain/.test(e.message)) throw e;
      /* transient RPC hiccup — keep polling */
    }
    await new Promise((r) => setTimeout(r, 2500));
  }
  // Timed out waiting — fall through; the server is the source of truth.
}
const sol = (lamports: number) => Math.round((lamports / 1e9) * 1000) / 1000;
const short = (pk: string) => `${pk.slice(0, 4)}…${pk.slice(-4)}`;
const txUrl = (sig: string) => `https://solscan.io/tx/${sig}?cluster=devnet`;
const ago = (at?: string) => {
  const m = at ? Math.max(0, Math.round((Date.now() - Date.parse(at)) / 60_000)) : NaN;
  return Number.isNaN(m) ? '' : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} d ago`;
};
/** Names to start from. */
const TRY = ['Charizard', 'Pikachu', 'Gengar', 'Umbreon', 'Mew', 'Rayquaza'];
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
type Toast = { kind: 'good' | 'bad'; text: string };

/**
 * The devnet card market: search ANY Pokémon card, buy a player's listing or a
 * fresh house print (payment + card in one transaction), manage your listings,
 * and see recent sales. Test SOL and test cards only. `children` is the rest of the shelf.
 */
export function CardMarket({ onToast, onBought, children }: { onToast: (t: Toast) => void; onBought: (r: Receipt) => void; children?: ReactNode }) {
  const { connection } = useConnection();
  const { publicKey, sendTransaction } = useWallet();
  const [q, setQ] = useState('');
  const [offers, setOffers] = useState<Offer[]>([]);
  const [sales, setSales] = useState<MarketSale[]>([]);
  const [mine, setMine] = useState<PlayerListing[]>([]);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);

  const asked = useRef(''); // the latest search: an answer to an older one is dropped
  const search = useCallback((term: string) => {
    asked.current = term;
    setLoading(true);
    apiClient
      .marketOffers(term)
      .then((r) => {
        if (asked.current !== term) return;
        setOffers(r.offers);
        setSales(r.sales);
      })
      .catch((e) => onToast({ kind: 'bad', text: e instanceof Error ? e.message : 'Search failed' }))
      .finally(() => { if (asked.current === term) setLoading(false); });
  }, [onToast]);
  const loadMine = useCallback(() => {
    apiClient.myListings().then((r) => setMine(r.listings)).catch(() => {});
  }, []);

  useEffect(() => {
    const fromUrl = new URLSearchParams(window.location.search).get('q');
    if (fromUrl) setQ(fromUrl.slice(0, 40));
  }, []);
  useEffect(() => {
    asked.current = q;
    setLoading(true); // from the first letter on, so “no card” only shows after an answer
    const t = setTimeout(() => search(q), 350);
    return () => clearTimeout(t);
  }, [q, search]);
  useEffect(loadMine, [loadMine]);

  const buy = async (o: Offer) => {
    if (!publicKey || !sendTransaction) return onToast({ kind: 'bad', text: 'Connect your wallet first.' });
    const key = o.kind + o.ref;
    setBusy(key);
    try {
      const { txBase64, assetId } = await apiClient.offerBuyTx(o.kind, o.ref);
      const tx = Transaction.from(Uint8Array.from(atob(txBase64), (c) => c.charCodeAt(0)));
      // The vault already signed its half — don't touch the blockhash.
      const sig = await sendTransaction(tx, connection);
      onToast({ kind: 'good', text: 'Approved. Payment and card move in one transaction…' });
      await waitForConfirmation(connection, sig);
      let done = false;
      for (let i = 0; i < 4 && !done; i++) {
        try {
          await apiClient.offerBuyConfirm(o.kind, o.ref, sig, assetId);
          done = true;
        } catch (e) {
          if (i === 3) throw e;
          await sleep(4000);
        }
      }
      window.dispatchEvent(new Event('balance-refresh'));
      window.dispatchEvent(new Event('das-settings-changed'));
      onToast({ kind: 'good', text: `Bought ${o.name}. It's in your collection.` });
      onBought({ name: o.name, image: o.image, priceSol: o.priceLamports / 1e9, signature: sig, assetId });
      search(q);
    } catch (e) {
      const m = e instanceof Error ? e.message : 'Purchase failed';
      onToast({
        kind: 'bad',
        text: /user rejected|rejected the request/i.test(m)
          ? 'You declined the transaction.'
          : /failed on-chain/i.test(m)
            ? 'The transaction failed on-chain. Nothing was charged.'
            : m,
      });
    } finally {
      setBusy(null);
    }
  };

  const manage = async (l: PlayerListing, action: 'cancel' | 'activate') => {
    setBusy('l' + l.id);
    try {
      if (action === 'cancel') await apiClient.cancelListing(l.id);
      else await apiClient.activateListing(l.id);
      onToast({ kind: 'good', text: action === 'cancel' ? `${l.name} is back in your collection.` : `${l.name} is now listed.` });
      window.dispatchEvent(new Event('das-settings-changed'));
      loadMine();
      search(q);
    } catch (e) {
      onToast({ kind: 'bad', text: e instanceof Error ? e.message : 'Failed' });
    } finally {
      setBusy(null);
    }
  };

  const searching = q.trim().length > 1;
  return (
    <div className="mk">
      <div className="mk-main">
        <div className="mk-find">
          <label className="search">
            <Search size={20} aria-hidden />
            <input className="input" type="search" enterKeyHint="search" placeholder="Search any Pokémon card" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search cards" />
          </label>
          <div className="picks">{TRY.map((t) => <button key={t} type="button" aria-pressed={q === t} onClick={() => setQ(q === t ? '' : t)}>{t}</button>)}</div>
        </div>

        {(searching || offers.length > 0) && (
          <section>
            <header className="mk-h"><h2>{searching ? `“${q.trim()}”` : 'For sale by players'}</h2>{searching && offers.length > 0 && <p className="muted">Nobody selling one? The house prints a new copy for you.</p>}</header>
            {loading && offers.length === 0 ? (
              <div className="tiles" aria-hidden>{Array.from({ length: 4 }, (_, i) => <span key={i} className="mk-wait skeleton" />)}</div>
            ) : offers.length === 0 ? (
              <p className="muted">No card by that name just now. Check the spelling, or try again in a minute: the card database is sometimes slow.</p>
            ) : (
              <div className="tiles" aria-busy={loading}>
                {offers.map((o, i) => {
                  const own = o.kind === 'player' && o.seller === publicKey?.toBase58();
                  const wait = busy === o.kind + o.ref;
                  return (
                    <article className="tile" key={o.kind + o.ref}>
                      <Scan url={o.image} alt={o.name} loading={i < 4 ? 'eager' : 'lazy'} />
                      <div>
                        <strong className="tile-name" title={o.name}>{cardTitle(o.name)}</strong>
                        <span className="tile-sub">{o.kind === 'player' ? <span>From {own ? 'you' : o.seller ? short(o.seller) : 'a player'}</span> : <span>New print</span>}{o.rarity && <span>{o.rarity}</span>}</span>
                      </div>
                      <div className="tile-foot">
                        <span className="price">{sol(o.priceLamports)} <small>SOL</small></span>
                        <button type="button" className="btn sm" disabled={wait || own} onClick={() => void buy(o)}>{wait ? 'In your wallet…' : own ? 'Yours' : 'Buy'}</button>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        )}
        {children}
      </div>

      <aside className="mk-side">
        {mine.length > 0 && (
          <section>
            <header className="mk-h"><h2>You’re selling</h2></header>
            <ul className="mk-rows">
              {mine.map((l) => (
                <li key={l.id}>
                  <Scan url={l.image} alt="" />
                  <span><b>{cardTitle(l.name)}</b><small>{l.status === 'pending' ? 'Waiting for the card to reach escrow' : `${sol(l.priceLamports)} SOL`}</small></span>
                  <span className="mk-do">
                    {l.status === 'pending' && <button className="btn sm" disabled={busy === 'l' + l.id} onClick={() => void manage(l, 'activate')}>Check</button>}
                    <button className="btn sm" disabled={busy === 'l' + l.id} onClick={() => void manage(l, 'cancel')} aria-label={`Take ${l.name} off the market`}>{busy === 'l' + l.id ? '…' : 'Cancel'}</button>
                  </span>
                </li>
              ))}
            </ul>
          </section>
        )}
        {sales.length > 0 && (
          <section>
            <header className="mk-h"><h2>Recent sales</h2></header>
            <ul className="mk-rows">
              {sales.map((s) => (
                <li key={s.signature}>
                  <Scan url={s.image} alt="" />
                  <span><a href={txUrl(s.signature)} target="_blank" rel="noopener noreferrer" title="See the transaction">{cardTitle(s.name)}</a><small>{s.kind === 'player' ? 'From a player' : 'New print'} to {s.buyer === publicKey?.toBase58() ? 'you' : short(s.buyer)}</small></span>
                  <span><b>{sol(s.lamports)} SOL</b><small>{ago(s.at)}</small></span>
                </li>
              ))}
            </ul>
          </section>
        )}
        <section className="mk-sell">
          <h2>Selling a card?</h2>
          <p className="muted">Open it in your collection and press Sell. It waits in escrow until someone buys it, and you get the price less {MARKET_FEE_BPS / 100}%.</p>
          <Link href="/collection" className="btn">Open your collection</Link>
        </section>
      </aside>
    </div>
  );
}

/** "Sell" under a collection card: pick a price, move the card into the vault, the listing goes live. */
export function SellButton({ assetId, rarity, onListed, onBusy }: {
  assetId: string;
  rarity: string | null;
  onListed: (msg: string) => void;
  onBusy: (busy: boolean) => void;
}) {
  const { connection } = useConnection();
  const { publicKey, sendTransaction } = useWallet();
  const [open, setOpen] = useState<boolean>(); // false once it has been closed: the keyboard goes back to Sell
  const [price, setPrice] = useState(String(printPriceLamports(rarity) / LAMPORTS)); // what the market asks for a new print of a card this rare
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    onBusy(busy);
    return () => onBusy(false); // gone mid-sale: don't leave the page waiting for it
  }, [busy, onBusy]);

  const list = async () => {
    if (!publicKey) return setErr('Connect your wallet first.');
    setErr(null);
    setBusy(true);
    try {
      const { listing, txBase64 } = await apiClient.listCardTx(assetId, Number(price));
      const tx = Transaction.from(Uint8Array.from(atob(txBase64), (c) => c.charCodeAt(0)));
      const sig = await sendTransaction(tx, connection);
      await waitForConfirmation(connection, sig);
      await apiClient.activateListing(listing.id);
      setOpen(false);
      onListed(`${listing.name} is listed for ${price} SOL on the market.`);
    } catch (e) {
      const m = e instanceof Error ? e.message : 'Listing failed';
      setErr(/user rejected|rejected the request/i.test(m) ? 'You declined the transaction.' : m);
    } finally {
      setBusy(false);
    }
  };

  if (!open) return <button type="button" className="btn accent" autoFocus={open === false} onClick={() => setOpen(true)}>Sell</button>;
  const lamports = Math.round(Number(price) * LAMPORTS);
  const allowed = lamports >= MIN_LIST_LAMPORTS && lamports <= MAX_LIST_LAMPORTS;
  return (
    <form className="cm-sell" onSubmit={(e) => { e.preventDefault(); void list(); }} onKeyDown={(e) => { if (e.key === 'Escape' && !busy) setOpen(false); }}>
      <label>
        <span className="sr-only">Price in SOL</span>
        <input className="input" type="number" min={MIN_LIST_LAMPORTS / LAMPORTS} max={MAX_LIST_LAMPORTS / LAMPORTS} step="0.001" required autoFocus value={price} onChange={(e) => setPrice(e.target.value)} />
        <span aria-hidden>SOL</span>
      </label>
      <button className="btn accent" disabled={busy}>{busy ? 'Listing…' : 'List it'}</button>
      <button type="button" className="btn ghost" disabled={busy} onClick={() => setOpen(false)}>Cancel</button>
      {err ? <p className="cm-sell-err" role="alert">{err}</p>
        : <p>{allowed ? `You get ${Number((splitSale(lamports).seller / LAMPORTS).toFixed(5))} SOL after the ${MARKET_FEE_BPS / 100}% market fee`
          : `Pick a price from ${MIN_LIST_LAMPORTS / LAMPORTS} to ${MAX_LIST_LAMPORTS / LAMPORTS} SOL`}</p>}
    </form>
  );
}
