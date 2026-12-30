'use client';

import type { ReactNode } from 'react';
import Link from 'next/link';
import type { BattleProfile, StatID } from '@battler/core';
import type { CollectionCard } from '@battler/das';
import { CopyAddress } from '@/components/CopyAddress';
import { Fighter } from '@/components/Fighter';
import { Scan } from '@/components/Scan';
import { TYPE_COLORS } from '@/lib/battle';
import { cardTitle } from '@/lib/cardLook';

/** The part of a battle profile the page shows. */
export type Sheet = Pick<BattleProfile, 'level' | 'types' | 'ability' | 'nature' | 'moves' | 'stats'>;

const STATS: [StatID, string][] = [['hp', 'HP'], ['atk', 'Attack'], ['def', 'Defense'], ['spa', 'Sp. Atk'], ['spd', 'Sp. Def'], ['spe', 'Speed']];

/** One card, large, beside the fighter it turns into and what that fighter can do. */
export function CardStage({ card, sheet, top, explorer, inTeam, action }: {
  card: CollectionCard;
  sheet?: Sheet;
  /** the stat that fills a bar: the best one among the cards on show */
  top: number;
  /** where the card can be looked up on chain; none for an example or a mock card */
  explorer?: string;
  /** undefined for a card that isn't yours */
  inTeam?: boolean;
  action?: ReactNode;
}) {
  const title = cardTitle(card.cardName, card.set);
  const color = (t?: string) => ({ '--t': (t && TYPE_COLORS[t]) || '#9099a1' }) as React.CSSProperties;
  const facts: [string, ReactNode][] = [
    ['Set', card.set], ['Number', card.cardNumber], ['Rarity', card.rarity], ['Year', card.year],
    ['Grade', card.grade && `${card.gradingCompany ?? ''} ${card.grade}`],
    ['On Solana', explorer && <><CopyAddress address={card.assetId} /> <a href={explorer} target="_blank" rel="noopener noreferrer">Explorer</a></>],
  ];
  return (
    <section className="co-show" aria-label={title} style={color(sheet?.types?.[0])}>
      <div className="co-card"><Scan key={card.assetId} url={card.cardImageUrl} w={720} alt={card.cardName} loading="eager" /></div>

      <div className="co-mon">
        <span className="co-floor" aria-hidden />
        {card.speciesId && <div key={card.assetId} className="stands"><Fighter species={card.speciesId} alt={card.speciesId} /></div>}
      </div>

      <div className="co-sheet">
        <h2>{title}</h2>
        {sheet ? (
          <>
            <p className="co-level"><b>Level {sheet.level}</b>{sheet.types?.map((t) => <span key={t} className="type" style={color(t)}>{t}</span>)}</p>
            {sheet.stats && (
              <dl className="co-stats">
                {STATS.map(([s, name]) => (
                  <div key={s}><dt>{name}</dt><dd>{sheet.stats![s]}</dd><i aria-hidden style={{ transform: `scaleX(${sheet.stats![s] / top})` }} /></div>
                ))}
              </dl>
            )}
            <ul className="co-moves" aria-label="Moves">{sheet.moves.map((m) => <li key={m}>{m}</li>)}</ul>
            <p className="co-more">
              {sheet.ability}, {sheet.nature} nature
              {inTeam !== undefined && <Link href="/team">{inTeam ? 'In your team' : 'Put it in your team'}</Link>}
            </p>
          </>
        ) : (
          <p className="co-more">This card’s fighter isn’t ready yet. Refresh to try again.</p>
        )}
        {action && <div className="co-do">{action}</div>}
      </div>

      <dl className="co-facts">{facts.map(([k, v]) => v && <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
    </section>
  );
}
