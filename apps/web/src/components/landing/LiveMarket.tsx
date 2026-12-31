'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { CardName } from '@/components/CardName';
import { Scan } from '@/components/Scan';
import { cardTitle } from '@/lib/cardLook';

type Offer = { ref: string; name: string; image: string; priceLamports: number };

const NAMES = ['Charizard', 'Pikachu', 'Mewtwo', 'Eevee', 'Gengar', 'Rayquaza'];
const SHOWN = 14;
const sol = (lamports: number) => (lamports / 1e9).toLocaleString('en-US', { maximumFractionDigits: 3 });

/** The market as it is this minute: pick a Pokémon and see its cards for sale. No answer, no section. */
export function LiveMarket() {
  const [name, setName] = useState(NAMES[0]!);
  const [shelf, setShelf] = useState<{ name: string; offers: Offer[] } | null>(null);
  const [near, setNear] = useState(false);
  const [failed, setFailed] = useState(false);
  const root = useRef<HTMLElement>(null);
  const row = useRef<HTMLUListElement>(null);

  // asked for once it is about to be seen
  useEffect(() => {
    const io = new IntersectionObserver((es) => { if (es.at(-1)!.isIntersecting) { setNear(true); io.disconnect(); } }, { rootMargin: '900px' });
    io.observe(root.current!);
    return () => io.disconnect();
  }, []);
  useEffect(() => {
    if (!near || failed) return;
    const stop = new AbortController();
    fetch(`/api/market/offers?q=${name.toLowerCase()}`, { signal: stop.signal })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((d: { offers: Offer[] }) => {
        if (!d.offers.length) throw new Error('none for sale');
        setShelf({ name, offers: d.offers.slice(0, SHOWN) });
        row.current?.scrollTo({ left: 0 });
      })
      .catch(() => { if (!stop.signal.aborted) setFailed(true); });
    return () => stop.abort();
  }, [near, name, failed]);

  if (failed && !shelf) return null;
  const picked = failed && shelf ? shelf.name : name; // no answer for a name: back to the last one that had cards
  const go = (way: number) => row.current?.scrollBy({ left: way * row.current.clientWidth * 0.7, behavior: 'smooth' });

  return (
    <section className="lm" ref={root} aria-labelledby="lm-h">
      <div className="lp-head jp-pad">
        <h2 id="lm-h" className="lp-h">Buy the card you want to fight with</h2>
        <div className="lm-go">
          <button type="button" className="btn" aria-label="Back" onClick={() => go(-1)}><ChevronLeft size={20} aria-hidden /></button>
          <button type="button" className="btn" aria-label="More cards" onClick={() => go(1)}><ChevronRight size={20} aria-hidden /></button>
          <Link href="/market" className="btn">Open the market</Link>
        </div>
      </div>
      <div className="picks lm-picks jp-pad" role="group" aria-label="Which Pokémon">
        {NAMES.map((n) => <button key={n} type="button" aria-pressed={n === picked} onClick={() => { setFailed(false); setName(n); }}>{n}</button>)}
      </div>
      <ul className="lm-row" ref={row} aria-busy={shelf?.name !== picked}>
        {(shelf?.offers ?? Array.from({ length: 7 }, () => null)).map((o, i) => (
          <li key={o?.ref ?? i}>
            {o ? (
              <Link href="/market">
                <Scan url={o.image} w={720} alt="" />
                <CardName>{cardTitle(o.name)}</CardName>
                <span>{sol(o.priceLamports)} SOL</span>
              </Link>
            ) : <span className="skeleton lm-wait" />}
          </li>
        ))}
      </ul>
    </section>
  );
}
