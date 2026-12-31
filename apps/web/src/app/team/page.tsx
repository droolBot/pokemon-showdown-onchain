'use client';

import { useState } from 'react';
import Link from 'next/link';
import { LayoutGroup, MotionConfig, motion } from 'framer-motion';
import type { CollectionCard } from '@battler/das';
import { useSession } from '@/components/Providers';
import { useAppData } from '@/components/AppDataProvider';
import { apiClient } from '@/lib/api';
import { TYPE_COLORS } from '@/lib/battle';
import { cardTitle } from '@/lib/cardLook';
import { clientCache } from '@/lib/clientCache';
import { CardName } from '@/components/CardName';
import { Scan } from '@/components/Scan';
import { PageShell, PageHero, EmptyState, Button, SignInGate } from '@/components/ui';
import './team.css';

/** A card is in one place at a time: pick it and it moves up into the team, pick it there and it goes back. */
export default function TeamPage() {
  const { signedIn } = useSession();
  const { assets: data, teamIds: selected, setTeamIds: setSelected, refreshTeam } = useAppData();
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  if (!signedIn) {
    return (
      <PageShell>
        <SignInGate title="Team" text="Sign in to pick the six cards you battle with." />
      </PageShell>
    );
  }

  const cards = data?.cards.filter((c) => c.playable) ?? [];
  const team = selected.flatMap((id) => cards.find((c) => c.assetId === id) ?? []);
  const ids = team.map((c) => c.assetId);
  const rest = cards.filter((c) => !ids.includes(c.assetId));
  const full = team.length >= 6;
  // a saved card that has left the wallet (sold, staked, traded) no longer takes up a place
  const gone = clientCache.getTeam()?.assetIds.filter((id) => !cards.some((c) => c.assetId === id)).length ?? 0;
  const changed = (clientCache.getTeam()?.assetIds ?? []).join() !== ids.join();

  const toggle = (assetId: string) => {
    setStatus(null);
    setErr(null);
    setSelected(ids.includes(assetId) ? ids.filter((id) => id !== assetId) : full ? ids : [...ids, assetId]);
  };

  const save = async () => {
    setSaving(true);
    setErr(null);
    try {
      await apiClient.setTeam(ids);
      clientCache.setTeam({ assetIds: ids });
      setSelected(ids);
      setStatus('Team saved');
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Save failed');
    } finally {
      setSaving(false);
    }
  };

  const face = (c: CollectionCard, i: number) => {
    const p = data!.profiles[c.assetId];
    const name = cardTitle(c.cardName, c.set);
    return (
      <>
        <motion.span className="tm-card" layoutId={c.assetId}><Scan url={c.cardImageUrl} alt="" loading={i < 6 ? 'eager' : 'lazy'} /></motion.span>
        <strong><CardName>{name}</CardName></strong>
        <span className="tm-is">Level {p?.level ?? '?'}{p?.types?.map((t) => <span key={t} className="type" style={{ '--t': TYPE_COLORS[t] } as React.CSSProperties}>{t}</span>)}</span>
      </>
    );
  };

  return (
    <PageShell>
      <PageHero
        title="Team"
        subtitle="Up to six of your cards. Each one fights as the Pokémon on it. A card at stake in a battle is locked until that battle ends."
        actions={cards.length > 0 && (
          <div className={`tm-save${changed ? ' is-due' : ''}`}>
            {err ? <span className="down" role="alert">{err}</span> : status && !changed && <span className="up" role="status">{status}</span>}
            {changed && <Button variant="ghost" onClick={() => { setErr(null); void refreshTeam(); }}>Undo changes</Button>}
            <Button onClick={() => void save()} disabled={!changed || saving || team.length === 0}>{saving ? 'Saving…' : 'Save team'}</Button>
          </div>
        )}
      />

      {cards.length > 0 && gone > 0 && (
        <p className="alert warn tm-gone">{gone === 1 ? 'A card in your saved team has' : `${gone} cards in your saved team have`} left your wallet. {full ? 'Save the team as it is now.' : rest.length ? `Fill the place${gone === 1 ? '' : 's'}, then save.` : 'Save the team without it.'}</p>
      )}

      {!data ? (
        <ol className="tm-team" aria-hidden>{Array.from({ length: 6 }, (_, i) => <li key={i}><span className="scan-none skeleton" /></li>)}</ol>
      ) : cards.length === 0 ? (
        <EmptyState
          title="No cards that can battle yet"
          description={<>Buy one on the market for test SOL, or <Link href="/add-card">add one you know</Link> to try things out.</>}
          actions={<Button href="/market">Open the market</Button>}
        />
      ) : (
        <MotionConfig reducedMotion="user" transition={{ type: 'spring', stiffness: 460, damping: 40 }}>
          <LayoutGroup>
            <ol className="tm-team" aria-label="Your team">
              {team.map((c, i) => (
                <motion.li key={c.assetId} layout="position">
                  <button type="button" className="cursor-target" onClick={() => toggle(c.assetId)} aria-label={`Take ${cardTitle(c.cardName, c.set)} out of the team`}>{face(c, i)}</button>
                </motion.li>
              ))}
              {Array.from({ length: Math.max(0, 6 - team.length) }, (_, i) => <li key={`empty-${i}`} className="tm-empty"><span>{team.length + i + 1}</span></li>)}
            </ol>

            <section className="tm-rest">
              <header>
                <h2>Your other cards</h2>
                <p className="muted">{rest.length === 0 ? 'Every card you own is in the team.' : full ? 'Your team is full. Take a card out to put another in.' : 'Pick a card to put it in the team.'}</p>
              </header>
              <div className="tm-grid">
                {rest.map((c, i) => (
                  <motion.div key={c.assetId} layout={rest.length < 60 ? 'position' : false}>
                    <button type="button" className="cursor-target" onClick={() => toggle(c.assetId)} disabled={full} aria-label={`Put ${cardTitle(c.cardName, c.set)} in the team`}>{face(c, i)}</button>
                  </motion.div>
                ))}
                {rest.length === 0 && <Link href="/market" className="btn">Get another card</Link>}
              </div>
            </section>
          </LayoutGroup>
        </MotionConfig>
      )}
    </PageShell>
  );
}
