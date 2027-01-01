'use client';

import type { ReactNode } from 'react';
import Link from 'next/link';
import type { BattleProfile, StatID } from '@battler/core';
import type { CollectionCard } from '@battler/das';
import { CopyAddress } from '@/components/CopyAddress';
import { Fighter } from '@/components/Fighter';
import { Scan } from '@/components/Scan';
import { Button } from '@/components/ui';
import { TYPE_COLORS } from '@/lib/battle';
import { moveInfo } from '@/lib/battlePlayer';
import { cardTitle } from '@/lib/cardLook';

/** The part of a battle profile the page shows. */
export type Sheet = Pick<BattleProfile, 'level' | 'types' | 'ability' | 'nature' | 'moves' | 'stats'>;

const STATS: [StatID, string][] = [['hp', 'HP'], ['atk', 'Attack'], ['def', 'Defense'], ['spa', 'Sp. Atk'], ['spd', 'Sp. Def'], ['spe', 'Speed']];

/** One card, large, the Pokémon that comes out of it, and what it can do. */
export function CardStage({ card, sheet, top, explorer, inTeam, sell }: {
  card: CollectionCard;
  sheet?: Sheet;
  /** the stat that fills a bar: the best one among your cards */
  top: number;
  /** where the card can be looked up on chain; none for a mock card */
  explorer?: string;
  inTeam: boolean;
  sell?: ReactNode;
}) {
  const title = cardTitle(card.cardName, card.set);
  const color = (t?: string) => ({ '--t': (t && TYPE_COLORS[t]) || '#9099a1' }) as React.CSSProperties;
  const best = Math.max(0, ...Object.values(sheet?.stats ?? {}));
  const printing = [card.set, card.cardNumber && `#${card.cardNumber.replace(/^#/, '')}`].filter(Boolean).join(' ');
  const facts = [card.rarity, card.year, card.grade && `${card.gradingCompany ?? ''} ${card.grade}`.trim()].filter(Boolean).join(', ');
  return (
    <section className="co-show" aria-label={title} style={color(sheet?.types?.[0])}>
      <figure className="co-card">
        <Scan key={card.assetId} url={card.cardImageUrl} w={720} alt={card.cardName} loading="eager" />
        <figcaption>
          <p>{printing && <b>{printing}</b>}{facts && <span>{facts}</span>}</p>
          {explorer && <p><CopyAddress address={card.assetId} /><a href={explorer} target="_blank" rel="noopener noreferrer">Solana Explorer</a></p>}
        </figcaption>
      </figure>

      <header className="co-name" style={{ '--n': Math.max(title.length, 6) } as React.CSSProperties}>
        <h2>{title}</h2>
        {sheet && <p><b>Level {sheet.level}</b>{sheet.types?.map((t) => <span key={t} className="type" style={color(t)}>{t}</span>)}</p>}
      </header>

      <div className="co-mon">
        <span className="co-floor" aria-hidden />
        {/* it comes out of its card, once its sprite is here */}
        {card.speciesId && <div key={card.assetId} className="stands"><Fighter species={card.speciesId} alt={card.speciesId} onLoad={(e) => e.currentTarget.parentElement!.classList.add('is-out')} /></div>}
      </div>

      <div className="co-sheet">
        {sheet ? (
          <>
            {sheet.stats && (
              <dl className="co-stats">
                {STATS.map(([s, name]) => (
                  <div key={s} className={sheet.stats![s] === best ? 'is-best' : undefined}><dt>{name}</dt><dd>{sheet.stats![s]}</dd><i aria-hidden style={{ transform: `scaleX(${sheet.stats![s] / top})` }} /></div>
                ))}
              </dl>
            )}
            <ul className="co-moves" aria-label="Moves">
              {sheet.moves.map((m) => { const { type } = moveInfo(m); return <li key={m}>{m}<span className="type" style={color(type)}>{type}</span></li>; })}
            </ul>
            <p className="co-more">{sheet.ability}, {sheet.nature} nature</p>
          </>
        ) : (
          <p className="co-more">This card’s Pokémon isn’t ready yet. Refresh to try again.</p>
        )}
        <div className="co-do">
          {inTeam ? <Button href="/battle">Battle with it</Button> : sheet && <Button href="/team">Put it in your team</Button>}
          {sell}
        </div>
      </div>
    </section>
  );
}
