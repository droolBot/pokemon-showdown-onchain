'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import type { CollectionCard } from '@battler/das';
import { useNetwork, useSession } from '@/components/Providers';
import { useAppData } from '@/components/AppDataProvider';
import { SellButton } from '@/components/market/CardMarket';
import { CardName } from '@/components/CardName';
import { Scan } from '@/components/Scan';
import { UnsupportedTile } from '@/components/UnsupportedTile';
import { Button } from '@/components/ui';
import { apiClient } from '@/lib/api';
import { cardTitle } from '@/lib/cardLook';
import { playCry } from '@/lib/cry';
import { printPriceLamports } from '@/lib/market/devnetOffers';
import { CardStage } from './CardStage';
import { EXAMPLES } from './examples';
import './collection.css';

type Sort = 'level' | 'rarity' | 'name';
const short = (k: string) => `${k.slice(0, 4)}…${k.slice(-4)}`;

/**
 * Your cards: the chosen one large beside the fighter it turns into, all of them under it. On a phone the
 * cards are a row to swipe through, and the one in the middle is the one on show. With no cards to show
 * (signed out, or an empty wallet) there are six examples, marked as such.
 */
export function Collection() {
  const { signedIn, pubkey, signIn, signingIn } = useSession();
  const network = useNetwork();
  const { assets: data, syncing, assetsError, refreshAssets, teamIds } = useAppData();
  const [mounted, setMounted] = useState(false); // signedIn is browser-only: until then, show neither state
  const [account, setAccount] = useState<string | null>(null);
  const [sort, setSort] = useState<Sort>('level');
  const [set, setSet] = useState('all');
  const [pick, setPick] = useState<string | null>(null);
  const [selling, setSelling] = useState(false); // a sale is with your wallet: the tray holds still
  const [err, setErr] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    setMounted(true);
    setPick(new URLSearchParams(window.location.search).get('card'));
  }, []);
  useEffect(() => {
    if (!signedIn) return setAccount(null);
    apiClient.balance().then((b) => setAccount(b.pubkey)).catch(() => setAccount(null));
  }, [signedIn]);

  const sets = useMemo(() => [...new Set(data?.cards.flatMap((c) => c.set || []))], [data]);
  const mine = useMemo(() => {
    const rank = (c: CollectionCard) =>
      sort === 'level' ? data?.profiles[c.assetId]?.level ?? 0 : sort === 'rarity' ? printPriceLamports(c.rarity) : 0;
    return (data?.cards ?? [])
      .filter((c) => !sets.includes(set) || c.set === set)
      // equal cards need an order too: the wallet reads back in a new one each time, and the first card is the one on show
      .sort((a, b) => rank(b) - rank(a)
        || cardTitle(a.cardName, a.set).localeCompare(cardTitle(b.cardName, b.set)) || a.assetId.localeCompare(b.assetId));
  }, [data, sets, set, sort]);

  const loading = !mounted || (signedIn && !data);
  const example = !loading && !mine.length;
  const cards = example ? EXAMPLES.cards : mine;
  const profiles = example ? EXAMPLES.profiles : data?.profiles ?? {};
  const card = loading ? undefined : cards.find((c) => c.assetId === pick) ?? cards[0];
  const top = Math.max(1, ...cards.flatMap((c) => Object.values(profiles[c.assetId]?.stats ?? {})));

  const row = useRef<HTMLDivElement>(null);
  const settle = useRef(0);
  const swipes = () => !!row.current && row.current.scrollWidth > row.current.clientWidth + 4;
  const choose = (id: string) => {
    setPick(id);
    if (!example) window.history.replaceState(window.history.state, '', `?card=${id}`); // Back, or a shared link, opens on the same card
  };
  const click = (c: CollectionCard) => {
    choose(c.assetId);
    playCry(c.speciesId);
    // far down a big collection the card on show is out of sight: bring it back
    const show = document.querySelector('.co-show');
    if (!swipes() && show && show.getBoundingClientRect().top < 0) show.scrollIntoView();
  };
  // a phone's row: whichever card comes to rest in the middle
  const onSwipe = () => {
    window.clearTimeout(settle.current);
    settle.current = window.setTimeout(() => {
      const el = row.current;
      if (!el || !swipes() || selling) return;
      const off = (c: HTMLElement) => Math.abs(c.offsetLeft + c.offsetWidth / 2 - el.scrollLeft - el.clientWidth / 2);
      const near = [...el.querySelectorAll<HTMLElement>('[data-id]')].sort((x, y) => off(x) - off(y))[0];
      if (near && near.dataset.id !== card?.assetId) choose(near.dataset.id!);
    }, 110);
  };
  // …and the other way round: a card chosen by link, tap or a new order comes to the middle
  const shown = card?.assetId;
  const order = cards.map((c) => c.assetId).join();
  useEffect(() => {
    const el = row.current;
    const c = el?.querySelector<HTMLElement>(`[data-id="${shown}"]`);
    if (el && c) el.scrollTo({ left: c.offsetLeft - (el.clientWidth - c.offsetWidth) / 2 });
  }, [shown, order]);
  const refresh = () => {
    setErr(null);
    void refreshAssets(true).catch((e) => setErr(e instanceof Error ? e.message : 'Failed to refresh'));
  };

  const devnet = network?.mode === 'devnet';
  const unsupported = data?.unsupported ?? [];
  const mismatch = pubkey && account && pubkey !== account;
  const problem = err ?? assetsError;

  let action;
  if (!signedIn) action = <Button href="/login?next=/collection">Sign in</Button>;
  else if (example) action = !problem && <Button href="/market">Get a card</Button>; // a failed read isn't an empty wallet
  else if (card && devnet) {
    action = (
      <SellButton
        key={card.assetId}
        assetId={card.assetId}
        rarity={card.rarity}
        onBusy={setSelling}
        onListed={(msg) => { setNotice(msg); void refreshAssets(true).catch(() => {}); }}
      />
    );
  }

  const count = `${data?.cards.length} ${data?.cards.length === 1 ? 'card' : 'cards'}`;
  return (
    <div className="co">
      {mismatch && (
        <div className="alert warn co-note">
          Your connected wallet ({short(pubkey)}) doesn&apos;t match the signed-in account ({short(account)}).{' '}
          <button className="btn sm" type="button" onClick={() => void signIn()} disabled={signingIn}>
            {signingIn ? 'Signing…' : 'Sign in again'}
          </button>
        </div>
      )}
      {notice && <div className="alert good co-note" role="status">{notice} <Link href="/market">View market</Link></div>}

      <header className="page-hero">
        <div className="page-hero-say">
          <h1>Collection</h1>
          {loading ? <p role="status">Reading your wallet…</p>
            : !signedIn ? <p>Six example cards. Sign in to see the ones in your wallet and how they fight.</p>
            : !example ? <p>{count} that can fight{unsupported.length > 0 && `, and ${unsupported.length} other ${unsupported.length === 1 ? 'thing' : 'things'} in your wallet`}</p>
            : (
              <p>
                {problem ? 'Your cards couldn’t be read just now. Refresh to try again; until then, here are six examples.'
                  : `No cards in this wallet yet, so here are six examples.${devnet ? ' The app runs on Solana devnet for testing: get a test card from the market or add one. Cards on mainnet don’t show up here.' : ''}`}
              </p>
            )}
        </div>
        {mounted && signedIn && (
          <div className="page-hero-actions">
            {problem && <span className="down" role="alert">{problem}</span>}
            <Button variant="secondary" size="sm" onClick={refresh} disabled={syncing || selling}>{syncing ? 'Refreshing…' : 'Refresh'}</Button>
            <Button variant="secondary" size="sm" href="/add-card">Add a card</Button>
          </div>
        )}
      </header>

      {card ? (
        <CardStage
          card={card}
          sheet={profiles[card.assetId]}
          top={top}
          explorer={!example && network?.onChain ? `https://explorer.solana.com/address/${card.assetId}${devnet ? '?cluster=devnet' : ''}` : undefined}
          inTeam={example ? undefined : teamIds.includes(card.assetId)}
          action={action}
        />
      ) : (
        <section className="co-show" aria-label="Loading your cards"><div className="co-card"><span className="scan-none skeleton" /></div></section>
      )}

      <section className="co-all">
        {!loading && !example && data!.cards.length > 1 && (
          <header>
            <h2>All your cards</h2>
            <select className="input sm" aria-label="Order" value={sort} disabled={selling} onChange={(e) => setSort(e.target.value as Sort)}>
              <option value="level">Highest level</option>
              <option value="rarity">Rarest</option>
              <option value="name">A to Z</option>
            </select>
            {sets.length > 1 && (
              <select className="input sm" aria-label="Set" value={set} disabled={selling} onChange={(e) => setSet(e.target.value)}>
                <option value="all">All sets</option>
                {sets.map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
            )}
          </header>
        )}
        <div className="co-cards" ref={row} role="radiogroup" aria-label="Choose a card" onScroll={onSwipe}>
          {loading ? Array.from({ length: 6 }, (_, i) => <span key={i} className="scan-none skeleton" aria-hidden />) : cards.map((c, i) => (
            <label key={c.assetId} data-id={c.assetId} className="cursor-target">
              <input type="radio" name="card" className="sr-only" checked={c === card} disabled={selling} onChange={() => click(c)} />
              <Scan url={c.cardImageUrl} alt="" loading={i < 6 ? 'eager' : 'lazy'} />
              <strong><CardName>{cardTitle(c.cardName, c.set)}</CardName></strong>
              <span>Level {profiles[c.assetId]?.level ?? '?'}{!example && teamIds.includes(c.assetId) && ', in your team'}</span>
            </label>
          ))}
        </div>
      </section>

      {!loading && unsupported.length > 0 && (
        <section className="co-not">
          <h2>Can’t fight</h2>
          <p>Other things in your wallet that have no fighter.</p>
          <ul>{unsupported.map((u) => <UnsupportedTile key={u.assetId} asset={u} />)}</ul>
        </section>
      )}
    </div>
  );
}
