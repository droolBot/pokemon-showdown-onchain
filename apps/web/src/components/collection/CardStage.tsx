'use client';

import { useState, type ComponentProps, type ReactNode } from 'react';
import Link from 'next/link';
import type { BattleProfile, StatID } from '@battler/core';
import type { CollectionCard } from '@battler/das';
import { CopyAddress } from '@/components/CopyAddress';
import { clientConfig } from '@/lib/clientConfig';
import { cardTitle, fighterPicture, scan, typeTone } from '@/lib/cardLook';
import { CardPrint } from './CardPrint';

/** The part of a battle profile the page shows. */
export type Sheet = Pick<BattleProfile, 'level' | 'types' | 'ability' | 'nature' | 'moves' | 'stats'>;

/** A card's scan. One our image proxy won't take is loaded from where it lives. */
export function Scan({ url, w, ...rest }: { url: string; w: 480 | 720 } & ComponentProps<'img'>) {
  const [direct, setDirect] = useState(false);
  // eslint-disable-next-line @next/next/no-img-element
  return <img {...rest} src={direct ? url : scan(url, w)} width={733} height={1024} onError={direct ? undefined : () => setDirect(true)} />;
}

/** The Pokémon the card turns into, walking out of it. */
function Fighter({ speciesId }: { speciesId: string }) {
  const sources = [fighterPicture(speciesId), `${clientConfig.spriteHost}/home/${speciesId}.png`];
  const [at, setAt] = useState(0);
  if (at === sources.length) return null;
  // eslint-disable-next-line @next/next/no-img-element
  return <img className="cs-mon" src={sources[at]} alt="" width={512} height={512} onError={() => setAt(at + 1)} />;
}

/** Clockwise from the top, the order the games draw it in. */
const SIDES: [StatID, string][] = [['hp', 'HP'], ['atk', 'Attack'], ['def', 'Defense'], ['spe', 'Speed'], ['spd', 'Sp. Def'], ['spa', 'Sp. Atk']];
const point = (i: number, r: number) => [Math.sin((i * Math.PI) / 3) * r, -Math.cos((i * Math.PI) / 3) * r] as const;

/** The games' six-sided stat chart. `top` is the stat that would reach the edge: the best one among the cards on show. */
function StatChart({ stats, top }: { stats: NonNullable<Sheet['stats']>; top: number }) {
  const shape = (r: (s: StatID) => number) => SIDES.map(([s], i) => point(i, r(s)).map((n) => n.toFixed(1)).join()).join(' ');
  return (
    <svg className="cs-stats" viewBox="-190 -112 380 224" role="img" aria-label={SIDES.map(([s, name]) => `${name} ${stats[s]}`).join(', ')}>
      <polygon className="cs-stats-edge" points={shape(() => 82)} />
      {SIDES.slice(0, 3).map(([s], i) => {
        const [x, y] = point(i, 82);
        return <line key={s} className="cs-stats-edge" x1={x} y1={y} x2={-x} y2={-y} />;
      })}
      <polygon className="cs-stats-fill" points={shape((s) => (82 * stats[s]) / top)} />
      {SIDES.map(([s, name], i) => {
        const [x, y] = point(i, i % 3 ? 94 : 98);
        return (
          <text key={s} x={x} y={y + 5} textAnchor={x > 1 ? 'start' : x < -1 ? 'end' : 'middle'}>
            {name} <tspan>{stats[s]}</tspan>
          </text>
        );
      })}
    </svg>
  );
}

/** One card, large, beside the fighter it turns into. */
export function CardStage({ card, sheet, top, explorer, inTeam, action }: {
  card: CollectionCard;
  sheet?: Sheet;
  top: number;
  /** where the card can be looked up on chain; none for an example or a mock card */
  explorer?: string;
  /** undefined for a card that isn't yours */
  inTeam?: boolean;
  action?: ReactNode;
}) {
  const title = cardTitle(card.cardName, card.set);
  const tone = typeTone(sheet?.types?.[0]);
  const url = card.cardImageUrl;
  return (
    <section className="cs" aria-label={title}>
      <CardPrint src={url && scan(url, 720)} tone={tone} />
      <figure className="cs-card">
        {url
          // the small scan from the tray is already here: it stands in until the sharp one has loaded
          ? <Scan key={card.assetId} url={url} w={720} alt={card.cardName} style={{ backgroundImage: `url("${scan(url, 480)}")` }} />
          : <span className="scan-none">{title}</span>}
        <figcaption>
          <div>
            <strong>{card.cardName}</strong>
            {card.set && !card.cardName.includes(card.set) && <span>{card.set}</span>}
            {card.grade && <span>Graded {card.gradingCompany} {card.grade}</span>}
            {explorer && <span className="cs-chain"><CopyAddress address={card.assetId} /> <a href={explorer} target="_blank" rel="noopener noreferrer">Solana Explorer</a></span>}
          </div>
          {action}
        </figcaption>
      </figure>

      <div className="cs-name"><h2 style={{ ['--n' as string]: title.length }}>{title}</h2></div>
      {card.speciesId && <Fighter key={card.assetId} speciesId={card.speciesId} />}

      <div className="cs-sheet">
        {sheet ? (
          <>
            <p className="cs-level">
              Level {sheet.level}
              {sheet.types?.map((t) => {
                const [h, k, l] = typeTone(t);
                return <span key={t} className="cs-type" style={{ ['--h' as string]: h, ['--k' as string]: k, ['--l' as string]: l }}>{t}</span>;
              })}
            </p>
            {sheet.stats && <StatChart stats={sheet.stats} top={top} />}
            <ul className="cs-moves">{sheet.moves.map((m) => <li key={m}>{m}</li>)}</ul>
            <p className="cs-more">
              {sheet.ability}, {sheet.nature} nature
              {inTeam !== undefined && <Link href="/team">{inTeam ? 'In your team' : 'Choose your team'}</Link>}
            </p>
          </>
        ) : (
          <p className="cs-more">This card&apos;s fighter isn&apos;t ready yet. Refresh to try again.</p>
        )}
      </div>
    </section>
  );
}
