'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useConnection, useWallet } from '@solana/wallet-adapter-react';
import { Transaction, VersionedTransaction } from '@solana/web3.js';
import { useSession, useNetwork } from '@/components/Providers';
import { FaucetLink } from '@/components/FaucetLink';
import { apiClient, type CollectionStats, type RosterCard } from '@/lib/api';
import { clientCache } from '@/lib/clientCache';
import { Sparkline } from '@/components/Sparkline';
import { PageShell, PageHero, EmptyState, Button, Pill, SignInGate } from '@/components/ui';
import { StaggerChildren, StaggerItem, HoverLift } from '@/components/motion';
import { CardMarket, waitForConfirmation } from '@/components/market/CardMarket';
import { PurchaseReceipt, type Receipt } from '@/components/market/PurchaseReceipt';

/** Credit the purchase via the server (authoritative — it re-verifies on-chain), retrying through devnet lag. */
async function confirmPurchaseWithRetry(listingId: string, signature: string, assetId: string): Promise<void> {
  let lastErr: unknown;
  for (let attempt = 0; attempt < 4; attempt++) {
    try {
      await apiClient.devnetBuyConfirm(listingId, signature, assetId);
      return;
    } catch (e) {
      lastErr = e;
      const msg = e instanceof Error ? e.message : '';
      if (/already processed|duplicate/i.test(msg)) return; // already credited = success
      await new Promise((r) => setTimeout(r, 4000));
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error('Could not confirm the purchase.');
}

/**
 * Real numbers only. Devnet: computed from the actual listings on this page.
 * Mainnet: Magic Eden's collection stats when it answers, otherwise dashes —
 * never a synthetic floor line or % change.
 */
function MarketOverview({ stats, cards, devnet }: { stats: CollectionStats | null; cards: RosterCard[]; devnet: boolean }) {
  const fmt = (v: number | null, suffix = '') => (v == null ? '—' : `${v.toLocaleString()}${suffix}`);
  const round = (n: number) => Math.round(n * 1000) / 1000;

  let kicker: string;
  let floor: number | null;
  let source: { cls: string; text: string } | null;
  let tiles: [string, string][];
  if (devnet) {
    const live = cards.filter((c) => c.priceSol != null && (c.stockRemaining ?? 1) > 0);
    const prices = live.map((c) => c.priceSol!);
    kicker = 'Cheapest card';
    floor = prices.length ? round(Math.min(...prices)) : null;
    source = null;
    tiles = [
      [fmt(live.length), 'Cards listed'],
      [fmt(live.reduce((n, c) => n + (c.stockRemaining ?? 0), 0)), 'Copies in stock'],
      [fmt(prices.length ? round(prices.reduce((a, b) => a + b, 0) / prices.length) : null, ' ◎'), 'Avg price'],
    ];
  } else {
    if (!stats) return <div className="market-overview skeleton" style={{ minHeight: 140 }} aria-hidden />;
    const live = stats.source === 'magiceden';
    kicker = `${stats.symbol} collection floor`;
    floor = stats.floorSol;
    source = live ? { cls: 'magiceden', text: 'Live from Magic Eden' } : { cls: 'indicative', text: 'Magic Eden unavailable' };
    tiles = [
      [fmt(stats.listedCount), 'Listed'],
      [fmt(stats.volumeAllSol, ' ◎'), 'Volume (all)'],
      [fmt(stats.avgPrice24hrSol, ' ◎'), 'Avg 24h'],
    ];
  }

  return (
    <div className="market-overview">
      <div className="mo-head">
        <div>
          <span className="mo-kicker">{kicker}</span>
          <div className="mo-floor">
            <span className="mo-floor-val">{floor != null ? `${floor} ◎` : 'No listings'}</span>
          </div>
        </div>
        {source && <span className={`mo-source ${source.cls}`}>{source.text}</span>}
      </div>
      <div className="mo-stats">
        {tiles.map(([v, l]) => (
          <div className="mo-stat" key={l}><span className="mo-stat-val">{v}</span><span className="mo-stat-lbl">{l}</span></div>
        ))}
      </div>
    </div>
  );
}

export default function MarketPage() {
  const { signedIn, pubkey } = useSession();
  const net = useNetwork();
  const { connection } = useConnection();
  const { publicKey, sendTransaction } = useWallet();
  // SSR-safe initial state; the sessionStorage cache is applied in the load effect.
  const [cards, setCards] = useState<RosterCard[]>([]);
  const [marketMode, setMarketMode] = useState<'devnet' | 'mainnet-owned'>('devnet');
  const [stats, setStats] = useState<CollectionStats | null>(null);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [buyingId, setBuyingId] = useState<string | null>(null);
  const [toast, setToast] = useState<{ kind: 'good' | 'bad'; text: string } | null>(null);
  const [receipt, setReceipt] = useState<Receipt | null>(null);
  const [all, setAll] = useState(false); // phones start with the first dozen
  const closeReceipt = useCallback(() => setReceipt(null), []);

  const isDevnet = net?.mode === 'devnet' || marketMode === 'devnet';
  const isMainnet = net?.mode === 'mainnet' || marketMode === 'mainnet-owned';

  const load = useCallback(() => {
    setLoading(true);
    setErr(null);
    apiClient
      .marketList(1)
      .then((r) => {
        setCards(r.cards);
        setMarketMode(r.marketMode);
        clientCache.setMarket({ cards: r.cards, marketMode: r.marketMode });
      })
      .catch((e) => setErr(e instanceof Error ? e.message : 'Failed to load roster'))
      .finally(() => setLoading(false));
  }, []);

  const buyDevnet = useCallback(async (card: RosterCard) => {
    setToast(null);
    if (!publicKey || !sendTransaction || !card.listingId) {
      setToast({ kind: 'bad', text: 'Connect your wallet first.' });
      return;
    }
    setBuyingId(card.listingId);
    try {
      const { txBase64, versioned, assetId } = await apiClient.devnetBuyTx(card.listingId);
      const raw = Uint8Array.from(atob(txBase64), (c) => c.charCodeAt(0));
      const tx = versioned ? VersionedTransaction.deserialize(raw) : Transaction.from(raw);
      // ATOMIC buy: this one transaction carries the SOL payment AND the cNFT
      // transfer (the vault already signed its half — do NOT touch the blockhash
      // or the vault signature dies). Approve within ~1 min or just retry.
      const sig = await sendTransaction(tx, connection);
      setToast({ kind: 'good', text: `Approved. Payment and card move in one transaction…` });
      // Devnet confirmation can exceed the wallet's 30s window; poll tolerantly
      // and let the server re-verify on-chain so a paid purchase always credits.
      await waitForConfirmation(connection, sig);
      await confirmPurchaseWithRetry(card.listingId, sig, assetId);
      window.dispatchEvent(new Event('balance-refresh'));
      window.dispatchEvent(new Event('das-settings-changed'));
      setToast({ kind: 'good', text: `Bought ${card.name}. It's in your collection.` });
      setReceipt({ name: card.name, image: card.image, priceSol: card.priceSol, signature: sig, assetId });
      load();
    } catch (e) {
      const m = e instanceof Error ? e.message : 'Purchase failed';
      setToast({
        kind: 'bad',
        text: /user rejected|rejected the request/i.test(m)
          ? 'You declined the transaction.'
          : /failed on-chain/i.test(m)
            ? 'The transaction failed on-chain. Nothing was charged.'
            : `${m} If SOL left your wallet, the card appears once it confirms. Reload in a minute.`,
      });
    } finally {
      setBuyingId(null);
    }
  }, [publicKey, sendTransaction, connection, load]);

  useEffect(() => {
    if (!signedIn) return;
    const c = clientCache.getMarket(); // instant paint from cache, then refresh
    if (c) {
      setCards(c.cards as RosterCard[]);
      setMarketMode(c.marketMode as 'devnet' | 'mainnet-owned');
    }
    load();
  }, [signedIn, load, net?.mode]);

  useEffect(() => {
    if (!signedIn) return;
    let alive = true;
    const pull = () => apiClient.marketStats().then((s) => alive && setStats(s)).catch(() => {});
    pull();
    const id = setInterval(pull, 60_000);
    return () => { alive = false; clearInterval(id); };
  }, [signedIn]);

  if (!signedIn) {
    return (
      <PageShell>
        <SignInGate title="Market" text="Sign in to buy cards and sell your own." />
      </PageShell>
    );
  }

  return (
    <PageShell>
      <PageHero
        title={isMainnet ? 'Your Cards' : 'Market'}
        host="clerk"
        subtitle={
          isMainnet
            ? 'Cards you own show up here. Buy new ones on Magic Eden or Phygitals.'
            : 'Buy and sell cards with test SOL. What you buy lands in your collection, ready to battle.'
        }
        actions={net ? <Pill mode={net.mode}>{net.cluster}</Pill> : undefined}
      />

      <MarketOverview stats={stats} cards={cards} devnet={isDevnet} />

      <div className={isDevnet ? 'muted' : 'alert info'} style={{ marginBottom: 16 }}>
        {isDevnet ? (
          <FaucetLink address={pubkey} />
        ) : (
          <>Mainnet shows <strong>cards you already own</strong>. To acquire more, buy on{' '}
            <a href="https://magiceden.io/marketplace/phygitals" target="_blank" rel="noopener noreferrer">Magic Eden</a>
            {' '}or{' '}
            <a href="https://phygitals.com/marketplace" target="_blank" rel="noopener noreferrer">Phygitals</a>.
          </>
        )}
      </div>

      {toast && (
        <div className={`alert ${toast.kind === 'good' ? 'good' : 'danger'}`}>
          {toast.text} {toast.kind === 'good' && <Link href="/collection">View collection</Link>}
        </div>
      )}
      {err && <div className="alert danger">{err}</div>}

      <PurchaseReceipt receipt={receipt} onClose={closeReceipt} />
      {isDevnet && <CardMarket onToast={setToast} onBought={setReceipt} />}
      {isDevnet && cards.length > 0 && <h2 className="cm-stock-title">Vault stock</h2>}

      {loading && cards.length === 0 ? (
        <div className="market-grid skeleton-grid" aria-hidden>
          {Array.from({ length: 4 }, (_, i) => (
            <div key={i} className="market-card skeleton" style={{ minHeight: 280 }} />
          ))}
        </div>
      ) : cards.length === 0 ? (
        <EmptyState
          title={isMainnet ? 'No owned cards yet' : 'No listings available'}
          description={
            isMainnet
              ? 'Connect a wallet with Phygitals cNFTs, or buy on Magic Eden / Phygitals.'
              : 'Everything is sold out right now. Check back later.'
          }
          actions={
            isMainnet ? (
              <>
                <a className="btn accent" href="https://magiceden.io/marketplace/phygitals" target="_blank" rel="noopener noreferrer">Magic Eden</a>
                <a className="btn secondary" href="https://phygitals.com/marketplace" target="_blank" rel="noopener noreferrer">Phygitals</a>
              </>
            ) : (
              <Button variant="secondary" onClick={load}>Refresh</Button>
            )
          }
        />
      ) : (
        <>
        <StaggerChildren className={`market-grid${all ? '' : ' is-cut'}`} immediate>
          {cards.map((c, i) => (
            <StaggerItem key={c.mint}>
              <HoverLift as="article">
                <div className="market-card">
                  <div className="market-img">
                    {c.image ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={c.image} alt={c.name} loading={i < 4 ? 'eager' : 'lazy'} style={{ width: '100%', maxWidth: 150, height: 'auto', objectFit: 'contain' }} />
                    ) : (
                      <div className="unsup-fallback" aria-hidden>{(c.name[0] ?? '?').toUpperCase()}</div>
                    )}
                  </div>
                  <div className="market-body">
                    <strong className="market-name" title={c.name}>{c.name}</strong>
                    <span className="muted market-sub">
                      <span className="chip-playable">Battle-ready</span>
                      {c.stockRemaining != null && (
                        <span><strong>{c.stockRemaining}</strong>{c.stockTotal != null ? ` of ${c.stockTotal}` : ''} left</span>
                      )}
                    </span>
                    {c.spark.length > 1 && (
                      <div className="market-spark">
                        <Sparkline data={c.spark} width={150} height={34} positive={c.changePct >= 0} />
                        <span className={`spark-change ${c.changePct >= 0 ? 'up' : 'down'}`}>
                          {c.changePct >= 0 ? '▲' : '▼'} {Math.abs(c.changePct)}%
                        </span>
                      </div>
                    )}
                    <div className="market-price">
                      {c.priceSol != null ? (
                        <span className="price-sol">{c.priceSol} ◎</span>
                      ) : (
                        <span className="price-unlisted">Owned</span>
                      )}
                    </div>
                    {c.canBuyInApp && c.listingId ? (
                      <button
                        type="button"
                        className="btn secondary sm block market-buy"
                        onClick={() => void buyDevnet(c)}
                        disabled={buyingId === c.listingId || (c.stockRemaining ?? 0) <= 0}
                      >
                        {buyingId === c.listingId ? 'Confirm in wallet…' : c.stockRemaining === 0 ? 'Sold out' : 'Buy'}
                      </button>
                    ) : isMainnet ? (
                      <div className="stack" style={{ gap: 6 }}>
                        <a className="btn accent sm block" href={c.magicEdenUrl ?? c.buyUrl} target="_blank" rel="noopener noreferrer">
                          View on Magic Eden
                        </a>
                        <a className="btn secondary sm block" href={c.phygitalsUrl ?? 'https://phygitals.com/marketplace'} target="_blank" rel="noopener noreferrer">
                          View on Phygitals
                        </a>
                      </div>
                    ) : (
                      <span className="btn secondary sm block" style={{ opacity: 0.6, pointerEvents: 'none' }}>Sold out</span>
                    )}
                  </div>
                </div>
              </HoverLift>
            </StaggerItem>
          ))}
        </StaggerChildren>
        {!all && cards.length > 12 && (
          <button type="button" className="btn block market-more" style={{ marginTop: 14 }} onClick={() => setAll(true)}>Show all {cards.length} cards</button>
        )}
        </>
      )}
    </PageShell>
  );
}
