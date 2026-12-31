'use client';

import { useEffect, useMemo, useState } from 'react';
import { BattleScreen } from '@/components/battle/BattleScreen';
import { useBattlePlayer } from '@/lib/useBattlePlayer';
import { PlayLink } from './PlayLink';
import type { TryCard } from './TryBattle';

type Recording = {
  moves: { move: string; id: string; type: string; pp: number; maxpp: number }[];
  /** what happens after a row of choices: "" is the opening, "13" is move 3 after move 1 */
  turns: Record<string, string[]>;
};

/** One card's recorded battle, played on the arena's own screen. */
export default function TryArena({ card, next, onNext, onFail }: { card: TryCard; /** who fights after this one */ next: string; onNext: () => void; onFail: () => void }) {
  const foe = card.trainer[0]!.toUpperCase() + card.trainer.slice(1); // the recordings name trainers in lower case
  const { feed, side: _side, reset: _reset, typing: _typing, ...playback } = useBattlePlayer((t) => t.replace(card.trainer.toUpperCase(), foe));
  const { field } = playback;
  const [rec, setRec] = useState<Recording | null>(null);
  const [path, setPath] = useState('');

  useEffect(() => {
    let alive = true;
    void import(`./try/${card.id}.json`).then(({ default: r }: { default: Recording }) => {
      if (!alive) return;
      setRec(r);
      feed(r.turns['']!);
    }).catch(() => alive && onFail()); // no connection: back to the film, not an empty field
    return () => { alive = false; };
  }, [card.id, feed]); // eslint-disable-line react-hooks/exhaustive-deps

  // what the server would ask: your moves, with their PP, and who is on the field
  const me = field.active.p1;
  const request = useMemo(() => (rec && me ? {
    active: [{ moves: rec.moves.map((m, i) => ({ ...m, pp: m.pp - [...path].filter((c) => c === String(i + 1)).length })) }],
    side: { pokemon: [{ ident: me.ident, details: `${me.species}, L${me.level}`, condition: `${me.hp}/${me.maxHp}`, active: true }] },
  } : null), [rec, path, me?.ident, me?.hp]); // eslint-disable-line react-hooks/exhaustive-deps

  const choose = (choice: string) => {
    const row = path + choice.replace('move ', '');
    const lines = rec?.turns[row];
    if (!lines) return;
    setPath(row);
    feed(lines);
  };

  const won = field.winner === 'You';
  const result = field.ended
    ? { won, lines: won ? [`You beat ${foe}`, 'In a real battle the winner takes the SOL or the card.'] : [`${foe} wins`, 'Try another card.'] }
    : null;

  return (
    <BattleScreen {...playback} secs={null} names={{ me: 'You', foe }} request={request} waitText="" result={result}
      onChoose={choose} onLeave={onNext} leaveText={`Fight as ${next}`} next={<PlayLink className="btn accent" />} />
  );
}
