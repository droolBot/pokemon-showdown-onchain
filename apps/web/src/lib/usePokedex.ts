import { useCallback, useEffect, useRef, useState } from 'react';
import type { TcgCard } from '@/lib/server/tcg';

export type { TcgCard };

/** "4/102": the number printed on the card. */
export const cardNumber = (c: TcgCard) => (c.number && c.printedTotal ? `${c.number}/${c.printedTotal}` : c.number);

/**
 * Real cards from the card database, a page at a time. A new name or filter starts over; a name shorter than
 * `min` letters asks for nothing. `failed` means the database didn't answer, which is not "no such card".
 */
export function usePokedex(q: string, filter = 'all', min = 0) {
  const [cards, setCards] = useState<TcgCard[]>([]);
  const [total, setTotal] = useState(0);
  const [next, setNext] = useState<number | null>(null);
  const [loading, setLoading] = useState(min === 0);
  const [failed, setFailed] = useState(false);
  const turn = useRef(0);
  const name = q.trim();

  const load = useCallback(async (page: number) => {
    const id = ++turn.current;
    setLoading(true);
    try {
      // v: skips what browsers cached before the cards had their details
      const res = await fetch(`/api/pokedex?q=${encodeURIComponent(name)}&filter=${filter}&page=${page}&pageSize=24&v=3`);
      if (!res.ok) throw new Error(`pokedex ${res.status}`);
      const data = (await res.json()) as { cards: TcgCard[]; hasMore: boolean; totalCount: number };
      if (id !== turn.current) return; // a newer search took over
      setCards((had) => (page > 1 ? [...had, ...data.cards] : data.cards));
      setTotal(data.totalCount);
      setNext(data.hasMore ? page + 1 : null);
      setFailed(false);
    } catch {
      if (id !== turn.current) return;
      setFailed(true);
      if (page === 1) setCards([]);
    } finally {
      if (id === turn.current) setLoading(false);
    }
  }, [name, filter]);

  useEffect(() => {
    turn.current++; // whatever is on its way belongs to the last search
    const ask = name.length >= min;
    setLoading(ask);
    setFailed(false);
    if (!ask) return setCards([]);
    const t = setTimeout(() => void load(1), 280);
    return () => clearTimeout(t);
  }, [load, name, min]);

  return { cards, total, loading, failed, more: next && (() => void load(next)), retry: () => void load(1) };
}
