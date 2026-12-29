'use client';

import { useCallback, useEffect, useState } from 'react';
import { useConnection, useWallet } from '@solana/wallet-adapter-react';
import { Transaction, type Connection } from '@solana/web3.js';
import { apiClient, type MarketSale, type Offer, type PlayerListing } from '@/lib/api';
import { LAMPORTS, MARKET_FEE_BPS, MAX_LIST_LAMPORTS, MIN_LIST_LAMPORTS, printPriceLamports, splitSale } from '@/lib/market/devnetOffers';
import { Panel } from '@/components/ui';
import type { Receipt } from '@/components/market/PurchaseReceipt';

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
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
type Toast = { kind: 'good' | 'bad'; text: string };

/**
 * The devnet card market: search ANY Pokémon card, buy a player's listing or a
 * fresh house print (payment + card in one transaction), manage your listings,
 * and see recent sales. Test SOL and test cards only.
 */
export function CardMarket({ onToast, onBought }: { onToast: (t: Toast) => void; onBought: (r: Receipt) => void }) {
  const { connection } = useConnection();
  const { publicKey, sendTransaction } = useWallet();
  const [q, setQ] = useState('');
  const [offers, setOffers] = useState<Offer[]>([]);
  const [sales, setSales] = useState<MarketSale[]>([]);
  const [mine, setMine] = useState<PlayerListing[]>([]);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);

  const search = useCallback((term: string) => {
    setLoading(true);
    apiClient
      .marketOffers(term)
      .then((r) => {
        setOffers(r.offers);
        setSales(r.sales);
      })
      .catch((e) => onToast({ kind: 'bad', text: e instanceof Error ? e.message : 'Search failed' }))
      .finally(() => setLoading(false));
  }, [onToast]);
  const loadMine = useCallback(() => {
    apiClient.myListings().then((r) => setMine(r.listings)).catch(() => {});
  }, []);

  useEffect(() => {
    const fromUrl = new URLSearchParams(window.location.search).get('q');
    if (fromUrl) setQ(fromUrl.slice(0, 40));
  }, []);
  useEffect(() => {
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
      onToast({ kind: 'good', text: `Bought ${o.name}! It's in your collection.` });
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

  return (
    <section className="cm">
      <div className="cm-head">
        <div>
          <h2>Every Pokémon card</h2>
          <p className="muted fine">
            Search any card. Player listings come first; if nobody is selling, the house prints a fresh devnet copy for you.
            Sell your own from the <a href="/collection">collection</a> page (2% market fee).
          </p>
        </div>
        <input
          className="input cm-search"
          type="search"
          placeholder="Search a card: Charizard, Mew…"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          aria-label="Search cards"
        />
      </div>

      {mine.length > 0 && (
        <Panel className="cm-list">
          <strong>My listings</strong>
          {mine.map((l) => (
            <div className="cm-row" key={l.id}>
              <span className="cm-row-name">{l.name}</span>
              <span>{sol(l.priceLamports)} ◎</span>
              <span className="muted">{l.status === 'pending' ? 'waiting for the card to reach escrow' : 'listed'}</span>
              <span className="cm-row-actions">
                {l.status === 'pending' && (
                  <button className="btn secondary sm" disabled={busy === 'l' + l.id} onClick={() => void manage(l, 'activate')}>Check</button>
                )}
                <button className="btn secondary sm" disabled={busy === 'l' + l.id} onClick={() => void manage(l, 'cancel')}>
                  {busy === 'l' + l.id ? '…' : 'Cancel'}
                </button>
              </span>
            </div>
          ))}
        </Panel>
      )}

      {loading && offers.length === 0 ? (
        <div className="market-grid skeleton-grid" aria-hidden>
          {Array.from({ length: 4 }, (_, i) => <div key={i} className="market-card skeleton" style={{ minHeight: 280 }} />)}
        </div>
      ) : offers.length === 0 ? (
        <p className="muted">{q.trim().length < 2 ? 'No player listings yet. Search a Pokémon to see every card.' : 'No cards found.'}</p>
      ) : (
        <div className="market-grid">
          {offers.map((o, i) => (
            <article className="market-card" key={o.kind + o.ref}>
              <div className="market-img">
                {o.image ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={o.image} alt={o.name} loading={i < 4 ? 'eager' : 'lazy'} style={{ width: '100%', maxWidth: 150, height: 'auto', objectFit: 'contain' }} />
                ) : (
                  <div className="unsup-fallback" aria-hidden>{(o.name[0] ?? '?').toUpperCase()}</div>
                )}
              </div>
              <div className="market-body">
                <strong className="market-name" title={o.name}>{o.name}</strong>
                <span className="muted market-sub">
                  <span className={`cm-tag ${o.kind}`}>{o.kind === 'player' ? 'Player' : 'House print'}</span>
                  {o.kind === 'player' && o.seller ? <span>{short(o.seller)}</span> : o.rarity ? <span>{o.rarity}</span> : null}
                </span>
                <div className="market-price"><span className="price-sol">{sol(o.priceLamports)} ◎</span></div>
                <button
                  type="button"
                  className="btn secondary sm block market-buy"
                  disabled={busy === o.kind + o.ref || (o.kind === 'player' && o.seller === publicKey?.toBase58())}
                  onClick={() => void buy(o)}
                >
                  {busy === o.kind + o.ref ? 'Confirm in wallet…' : o.kind === 'player' && o.seller === publicKey?.toBase58() ? 'Your listing' : 'Buy'}
                </button>
              </div>
            </article>
          ))}
        </div>
      )}

      {sales.length > 0 && (
        <Panel className="cm-list cm-sales">
          <strong>Recent sales</strong>
          {sales.map((s) => (
            <div className="cm-row" key={s.signature}>
              <span className="cm-row-name">{s.name}</span>
              <span>{sol(s.lamports)} ◎</span>
              <span className="muted">{s.kind === 'player' ? 'from a player' : 'new print'} to {short(s.buyer)}</span>
              <a href={txUrl(s.signature)} target="_blank" rel="noopener noreferrer">View</a>
            </div>
          ))}
        </Panel>
      )}
    </section>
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
