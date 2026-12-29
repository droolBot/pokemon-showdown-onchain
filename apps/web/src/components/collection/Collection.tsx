'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import type { CollectionCard } from '@battler/das';
import { useNetwork, useSession } from '@/components/Providers';
import { useAppData } from '@/components/AppDataProvider';
import { SellButton } from '@/components/market/CardMarket';
import { UnsupportedTile } from '@/components/UnsupportedTile';
import { Button } from '@/components/ui';
import { apiClient } from '@/lib/api';
import { cardTitle, typeTone } from '@/lib/cardLook';
import { playCry } from '@/lib/cry';
import { printPriceLamports } from '@/lib/market/devnetOffers';
import { CardStage, Scan } from './CardStage';
import { EXAMPLES } from './examples';
import './collection.css';

type Sort = 'level' | 'rarity' | 'name';
const short = (k: string) => `${k.slice(0, 4)}…${k.slice(-4)}`;
const ROOM = ['--room-h', '--room-k', '--room-l']; // in the order of a Tone

/**
 * Your cards: the chosen one large beside the fighter it turns into, the rest in a tray under it. With
 * no cards to show (signed out, or an empty wallet) the stage holds six examples, marked as such.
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

  useEffect(() => setMounted(true), []);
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

  // the room takes the colour of the card on show (loupe.css)
  const tone = card && typeTone(profiles[card.assetId]?.types?.[0]);
  useEffect(() => {
    if (!tone) return;
    const room = document.documentElement.style;
    ROOM.forEach((p, i) => room.setProperty(p, String(tone[i])));
    return () => ROOM.forEach((p) => room.removeProperty(p));
  }, [tone]);

  const choose = (id: string, speciesId: string | null) => {
    setPick(id);
    playCry(speciesId);
    // far down a big collection the stage is out of sight: bring it back
    const stage = document.querySelector('.cs');
    if (stage && stage.getBoundingClientRect().top < -window.innerHeight / 4) stage.scrollIntoView();
  };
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

  return (
    <div className="coll">
      {(mismatch || notice) && (
        <div className="coll-notes">
          {mismatch && (
            <div className="alert warn">
              Your connected wallet ({short(pubkey)}) doesn&apos;t match the signed-in account ({short(account)}).{' '}
              <button className="btn secondary sm" type="button" onClick={() => void signIn()} disabled={signingIn}>
                {signingIn ? 'Signing…' : 'Sign in again'}
              </button>
            </div>
          )}
          {notice && <div className="alert good" role="status">{notice} <Link href="/market">View market</Link></div>}
        </div>
      )}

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
        <section className="cs is-loading" aria-label="Loading your cards"><span className="scan-none" /></section>
      )}

      <section className="ct">
        <header className="ct-head">
          <h1>Collection</h1>
          {loading ? <p role="status">Reading your wallet…</p>
            : !signedIn ? <p>Six example cards. Sign in to see the ones in your wallet and how they fight.</p>
            : example ? (
              <p>
                {problem ? 'Your cards couldn’t be read just now. Refresh to try again; until then, here are six examples.'
                  : `No cards in this wallet yet, so here are six examples.${devnet ? ' The app runs on Solana devnet for testing: get a test card from the market or add one. Cards on mainnet don’t show up here.' : ''}`}
              </p>
            ) : (
              <>
                <p>{data!.cards.length} {data!.cards.length === 1 ? 'card' : 'cards'}{unsupported.length > 0 && <span>, and {unsupported.length} that can’t fight</span>}</p>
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
              </>
            )}
          {mounted && signedIn && (
            <div className="ct-do">
              {problem && <span className="ct-err" role="alert">{problem}</span>}
              <Button variant="secondary" size="sm" onClick={refresh} disabled={syncing || selling}>{syncing ? 'Refreshing…' : 'Refresh'}</Button>
              <Button variant="secondary" size="sm" href="/add-card">Add a card</Button>
            </div>
          )}
        </header>

        <fieldset className="ct-cards" disabled={selling}>
          <legend className="sr-only">Choose a card</legend>
          {loading ? Array.from({ length: 8 }, (_, i) => <span key={i} className="scan-none" aria-hidden />) : cards.map((c) => (
            <label key={c.assetId} className="ct-card cursor-target">
              <input type="radio" name="card" className="sr-only" checked={c === card} onChange={() => choose(c.assetId, c.speciesId)} />
              {c.cardImageUrl ? <Scan url={c.cardImageUrl} w={480} alt="" loading="lazy" /> : <span className="scan-none" />}
              <strong>{cardTitle(c.cardName, c.set)}</strong>
              <span>Level {profiles[c.assetId]?.level ?? '?'}</span>
            </label>
          ))}
        </fieldset>
      </section>

      {!loading && unsupported.length > 0 && (
        <section className="cu">
          <h2>Can&apos;t fight</h2>
          <p>Other things in your wallet that have no fighter.</p>
          <ul>{unsupported.map((u) => <UnsupportedTile key={u.assetId} asset={u} />)}</ul>
        </section>
      )}
    </div>
  );
}
