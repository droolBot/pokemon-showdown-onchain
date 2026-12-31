'use client';

import Link from 'next/link';
import type { CollectionCard } from '@battler/das';
import { cardTitle } from '@/lib/cardLook';
import { CardName } from './CardName';
import { Scan } from './Scan';

/** Choose one of your cards: to stake, or to trade away. */
export function CardPicker({ cards, value, onPick, label }: { cards: CollectionCard[]; value: string | null; onPick: (assetId: string) => void; label: string }) {
  if (cards.length === 0) return <p className="muted">You have no card that can battle yet. <Link href="/market">Buy one</Link> or <Link href="/add-card">add one</Link>.</p>;
  return (
    <div className="cardpick" role="group" aria-label={label}>
      {cards.map((c) => {
        const name = cardTitle(c.cardName, c.set);
        return (
          <button key={c.assetId} type="button" className="cursor-target" aria-pressed={value === c.assetId} onClick={() => onPick(c.assetId)}>
            <Scan url={c.cardImageUrl} alt={name} />
            <CardName>{name}</CardName>
          </button>
        );
      })}
    </div>
  );
}
