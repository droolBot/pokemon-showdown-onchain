'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useSession } from '@/components/Providers';
import { useAppData } from '@/components/AppDataProvider';
import { apiClient } from '@/lib/api';
import { clientCache } from '@/lib/clientCache';
import { CardTile } from '@/components/CardTile';
import { PageShell, PageHero, EmptyState, Button, Badge, SignInGate } from '@/components/ui';
import { StaggerChildren, StaggerItem, HoverLift } from '@/components/motion';
import { Icon } from '@/components/Icon';
import { TYPE_COLORS, monSprite } from '@/lib/battle';
import './team.css';

export default function TeamPage() {
  const { signedIn } = useSession();
  const { assets: data, teamIds: selected, setTeamIds: setSelected, refreshTeam } = useAppData();
  const [status, setStatus] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const toggle = (assetId: string, playable: boolean) => {
    if (!playable) return;
    setStatus(null);
    setSelected((cur) => {
      if (cur.includes(assetId)) return cur.filter((id) => id !== assetId);
      if (cur.length >= 6) return cur;
      return [...cur, assetId];
    });
  };

  const save = async () => {
    setStatus(null);
    setErr(null);
    try {
      await apiClient.setTeam(selected);
      clientCache.setTeam({ assetIds: selected });
      setStatus('Team saved');
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Save failed');
    }
  };

  if (!signedIn) {
    return (
      <PageShell>
        <SignInGate title="Team"
        host="acetrainer" text="Sign in to pick the six cards you battle with." />
      </PageShell>
    );
  }

  const playableCards = data?.cards.filter((c) => c.playable) ?? [];
  const partySlots = Array.from({ length: 6 }, (_, i) => selected[i] ?? null);

  return (
    <PageShell>
      <PageHero
        title="Team"
        host="acetrainer"
        subtitle="Pick up to six of your cards. Each one fights as its Pokémon."
        stats={[
          { value: `${selected.length}/6`, label: 'Selected' },
          { value: String(playableCards.length), label: 'Available' },
        ]}
        actions={
          <>
            {status && <Badge variant="good">{status}</Badge>}
            {err && <Badge style={{ color: 'var(--danger)', borderColor: 'var(--danger)' }}>{err}</Badge>}
            <Button variant="secondary" size="sm" onClick={() => void refreshTeam()}>Refresh</Button>
            <Button variant="accent" onClick={save} disabled={selected.length === 0}>Save team</Button>
          </>
        }
      />

      <div className="stake-reminder">
        <Icon name="shield" size={18} />
        Cards staked in wager battles are locked until the match ends.
      </div>

      {/* the party screen: whoever leads is big on the left, the other five beside it */}
      <div className="pt" aria-label="Your party of six">
        {partySlots.map((assetId, i) => {
          const card = assetId && data ? data.cards.find((c) => c.assetId === assetId) : null;
          const prof = card ? data!.profiles[card.assetId] : null;
          if (!card || !prof) return <div key={i} className="pt-slot is-empty"><span>{i === 0 ? 'Pick your lead below' : 'Empty'}</span></div>;
          return (
            <button key={i} type="button" className="pt-slot" title={`Take ${card.cardName} out of the team`} onClick={() => toggle(card.assetId, card.playable)}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={monSprite(prof.species, false)} alt="" />
              <b>{prof.species}</b>
              <span className="pt-lv">Lv{prof.level}</span>
              <span className="pt-types">{prof.types?.map((t) => <i key={t} className="type-chip" style={{ background: TYPE_COLORS[t] ?? '#9099a1' }}>{t}</i>)}</span>
              {prof.stats && <span className="pt-hp">HP {prof.stats.hp}</span>}
            </button>
          );
        })}
      </div>

      {!data ? (
        <div className="grid skeleton-grid" aria-hidden>
          {Array.from({ length: 6 }, (_, i) => (
            <div key={i} className="card-tile skeleton" style={{ minHeight: 220 }} />
          ))}
        </div>
      ) : playableCards.length === 0 ? (
        <EmptyState
          title="No playable cards"
          description={
            <>
              <Link href="/add-card">Add a card</Link> or check <Link href="/settings">Settings</Link>.
            </>
          }
          actions={<Button href="/add-card" variant="accent">Add a card</Button>}
        />
      ) : (
        <StaggerChildren className="grid">
          {playableCards.map((c, i) => (
            <StaggerItem key={c.assetId} className="card-cell">
              <HoverLift className="card-lift">
                <CardTile
                  card={c}
                  profile={data.profiles[c.assetId]}
                  selected={selected.includes(c.assetId)}
                  ribbon={selected.includes(c.assetId) ? 'In team' : undefined}
                  onClick={() => toggle(c.assetId, c.playable)}
                  eager={i < 4}
                />
              </HoverLift>
            </StaggerItem>
          ))}
        </StaggerChildren>
      )}
    </PageShell>
  );
}
