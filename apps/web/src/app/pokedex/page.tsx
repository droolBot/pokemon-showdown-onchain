'use client';

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Icon } from '@/components/Icon';
import { CardReel } from '@/components/CardReel';

interface PdxCard {
  id: string;
  name: string;
  number: string | null;
  rarity: string | null;
  set: string | null;
  year: string | null;
  image: string;
  thumb: string;
  printedTotal?: number | null;
  stage?: string | null;
  types?: string[];
  hp?: string | null;
  artist?: string | null;
}

/** Curated iconic Base Set holos for the WebGL hero gallery (always available). */
const HERO_ITEMS = [
  { image: 'https://images.pokemontcg.io/base1/4.png', text: 'Charizard' },
  { image: 'https://images.pokemontcg.io/base1/2.png', text: 'Blastoise' },
  { image: 'https://images.pokemontcg.io/base1/15.png', text: 'Venusaur' },
  { image: 'https://images.pokemontcg.io/base1/10.png', text: 'Mewtwo' },
  { image: 'https://images.pokemontcg.io/base1/16.png', text: 'Zapdos' },
  { image: 'https://images.pokemontcg.io/base1/1.png', text: 'Alakazam' },
  { image: 'https://images.pokemontcg.io/base1/6.png', text: 'Gyarados' },
  { image: 'https://images.pokemontcg.io/base1/14.png', text: 'Raichu' },
  { image: 'https://images.pokemontcg.io/base1/8.png', text: 'Machamp' },
  { image: 'https://images.pokemontcg.io/base1/12.png', text: 'Ninetales' },
  { image: 'https://images.pokemontcg.io/base1/11.png', text: 'Nidoking' },
  { image: 'https://images.pokemontcg.io/base1/5.png', text: 'Clefairy' },
] as const;

const FILTERS = [
  { id: 'all', label: 'See All' },
  { id: 'mega', label: 'Mega Evolution' },
  { id: 'ex', label: 'Pokémon ex' },
  { id: 'vmax', label: 'VMAX' },
  { id: 'special', label: 'Special Art' },
] as const;

const STILL = '(max-width: 760px), (prefers-reduced-motion: reduce)'; // phones open without the flight

/**
 * Opening a card, as in the landing's Pokédex film: it lifts out of the grid to a large scan,
 * turns in the light once, and its details slide in beside it. Click anywhere or Esc to put it back.
 */
function CardInspect({ card, from, hint, onClose }: { card: PdxCard; from: HTMLElement | null; hint: boolean; onClose: () => void }) {
  const cardRef = useRef<HTMLSpanElement>(null);
  const turnRef = useRef<HTMLSpanElement>(null);
  const [hi, setHi] = useState(false);
  const [closing, setClosing] = useState(false);

  // the thumbnail → card offset, as a transform on the card in its final spot
  const offset = () => {
    const a = from!.getBoundingClientRect();
    const b = cardRef.current!.getBoundingClientRect();
    return `translate(${a.left - b.left}px, ${a.top - b.top}px) scale(${a.width / b.width})`;
  };
  const still = () => !from || window.matchMedia(STILL).matches;

  useLayoutEffect(() => {
    if (from) from.style.visibility = 'hidden';
    if (!still()) {
      cardRef.current!.animate([{ transform: offset() }, { transform: 'none' }], {
        duration: 750, easing: 'cubic-bezier(0.65, 0, 0.35, 1)',
      });
      // once it lands: a slow turn in the light, the glare sweeping across the scan
      const turn = { delay: 770, duration: 2400, easing: 'ease-in-out' };
      turnRef.current!.animate(
        [0, -16, 13, -6, 0].map((y, i) => ({ transform: `perspective(1100px) rotateY(${y}deg) rotateX(${[0, 7, -5, 3, 0][i]}deg)` })),
        turn,
      );
      turnRef.current!.querySelector('.glare')!.animate(
        [{ backgroundPosition: '100% 100%' }, { backgroundPosition: '0% 0%' }],
        { ...turn, easing: 'ease-in-out' },
      );
    }
    return () => { if (from) from.style.visibility = ''; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const close = useCallback(() => {
    if (closing) return;
    setClosing(true);
    if (still()) return onClose();
    const run = cardRef.current!.animate([{ transform: 'none' }, { transform: offset() }], {
      duration: 340, easing: 'cubic-bezier(0.4, 0, 0.2, 1)', fill: 'forwards',
    });
    run.onfinish = onClose;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [closing, onClose]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && close();
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = '';
      window.removeEventListener('keydown', onKey);
    };
  }, [close]);

  const num = card.number ? (card.printedTotal ? `${card.number}/${card.printedTotal}` : card.number) : null;
  const facts = [card.stage, card.types?.join(' / '), card.hp && `${card.hp} HP`].filter(Boolean);

  return (
    <div className={`pdx-insp${closing ? ' is-closing' : ''}`} role="dialog" aria-modal="true" aria-labelledby="pdx-insp-h" onClick={close}>
      <span className="pdx-insp-card" ref={cardRef}>
        <span className="pdx-insp-turn" ref={turnRef}>
          {/* the thumbnail is already loaded; the full scan fades in over it */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={card.thumb} alt="" aria-hidden />
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={card.image} alt={`${card.name}, full card scan`} className={hi ? 'on' : ''} onLoad={() => setHi(true)} />
          <span className="glare" aria-hidden />
        </span>
      </span>
      <div className="pdx-insp-info">
        <h2 id="pdx-insp-h">{card.name}</h2>
        <p>{[card.set ?? 'Pokémon TCG', card.rarity, num].filter(Boolean).join(' · ')}</p>
        {facts.length > 0 && <p>{facts.join(' · ')}</p>}
        {card.artist && <span className="pdx-insp-pill">Illustrated by {card.artist}</span>}
      </div>
      {hint && <p className="pdx-insp-toast">Open any card to inspect the real scan.</p>}
      <button type="button" className="pdx-insp-close" onClick={close} autoFocus>Close</button>
    </div>
  );
}

export default function PokedexPage() {
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState<string>('all');
  const [cards, setCards] = useState<PdxCard[]>([]);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false); // the card database didn't answer (≠ no matches)
  const [active, setActive] = useState<{ card: PdxCard; from: HTMLElement | null; hint: boolean } | null>(null);
  const hinted = useRef(false); // the "open any card" hint shows on the first card only
  const [mounted, setMounted] = useState(false);
  const reqId = useRef(0);

  useEffect(() => {
    setMounted(true);
    const initial = new URLSearchParams(window.location.search).get('q'); // from the landing's search
    if (initial) setQ(initial.slice(0, 60));
  }, []);

  const fetchPage = useCallback(
    async (nextPage: number, append: boolean) => {
      const id = ++reqId.current;
      setLoading(true);
      try {
        const url = `/api/pokedex?q=${encodeURIComponent(q)}&filter=${filter}&page=${nextPage}&pageSize=24&v=3`; // v: busts browser-cached pages from before card details
        const res = await fetch(url);
        if (!res.ok) throw new Error(`pokedex ${res.status}`);
        const data = (await res.json()) as { cards: PdxCard[]; hasMore: boolean; totalCount: number };
        if (id !== reqId.current) return; // a newer request superseded this one
        setFailed(false);
        setCards((prev) => (append ? [...prev, ...data.cards] : data.cards));
        setHasMore(!!data.hasMore);
        setTotal(data.totalCount ?? 0);
        setPage(nextPage);
      } catch {
        if (id !== reqId.current) return;
        setFailed(true);
        if (!append) setCards([]);
      } finally {
        if (id === reqId.current) setLoading(false);
      }
    },
    [q, filter],
  );

  // Debounced reset whenever the query or filter changes.
  useEffect(() => {
    const t = setTimeout(() => void fetchPage(1, false), 280);
    return () => clearTimeout(t);
  }, [q, filter, fetchPage]);

  return (
    <div className="pdx">
      <div className="pdx-bg" aria-hidden>
        <span className="pdx-bg-grid" />
        <span className="pdx-bg-glow one" />
        <span className="pdx-bg-glow two" />
      </div>

      {/* ───────── HERO — WebGL circular card gallery ───────── */}
      <section className="pdx-hero">
        <div className="pdx-hero-head">
          <h1 className="pdx-title">POKÉ<span>DEX</span></h1>
          <p className="pdx-lede">
            Every Pokémon Trading Card Game card, in one place. Drag the reel, then search the full
            archive below. Tap any card to inspect the real scan.
          </p>
        </div>
        <div className="pdx-gallery">
          <CardReel items={HERO_ITEMS.map((it) => ({ image: it.image, text: it.text }))} />
        </div>
        <span className="pdx-hero-rule" aria-hidden />
      </section>

      {/* ───────── CONTROLS ───────── */}
      <section className="pdx-controls" id="search">
        <div className="pdx-search">
          <Icon name="search" size={18} />
          <input
            type="text"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search 20,000+ cards: Charizard, Pikachu, Mewtwo…"
            aria-label="Search cards by name"
          />
          {q && (
            <button type="button" className="pdx-search-clear" onClick={() => setQ('')} aria-label="Clear search">
              <Icon name="close" size={15} />
            </button>
          )}
        </div>
        <div className="pdx-filters" role="tablist" aria-label="Card filters">
          {FILTERS.map((f) => (
            <button
              key={f.id}
              type="button"
              role="tab"
              aria-selected={filter === f.id}
              className={`pdx-pill ${filter === f.id ? 'on' : ''}`}
              onClick={() => setFilter(f.id)}
            >
              {f.label}
            </button>
          ))}
        </div>
      </section>

      {/* ───────── GRID ───────── */}
      <section className="pdx-results">
        {total > 0 && (
          <p className="pdx-count">{total.toLocaleString()} cards{q ? ` matching “${q}”` : ''}</p>
        )}
        <div className="pdx-grid">
          {cards.map((c, i) => (
            <button
              key={`${c.id}-${i}`}
              type="button"
              className="pdx-card"
              style={{ animationDelay: `${(i % 24) * 28}ms` }}
              onClick={(e) => {
                setActive({ card: c, from: e.currentTarget.querySelector('.pdx-card-inner'), hint: !hinted.current });
                hinted.current = true;
              }}
              aria-label={`Inspect ${c.name}`}
            >
              <span className="pdx-card-inner">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img className="pdx-card-img" src={c.thumb} alt={c.name} loading="lazy" />
                <span className="pdx-card-shine" />
                <span className="pdx-card-zoom"><Icon name="search" size={15} /></span>
              </span>
              <span className="pdx-card-meta">
                <span className="pdx-card-name" title={c.name}>{c.name}</span>
                <span className="pdx-card-sub">{c.set ?? '—'}{c.rarity ? ` · ${c.rarity}` : ''}</span>
              </span>
            </button>
          ))}

          {loading && cards.length === 0 &&
            Array.from({ length: 12 }).map((_, i) => <span key={i} className="pdx-card skeleton" />)}
        </div>

        {!loading && cards.length === 0 && (
          <div className="pdx-empty">
            <span className="pdx-empty-ball" />
            {failed ? (
              <>
                <p>The card database didn’t respond.</p>
                <button type="button" className="pdx-btn pdx-btn-load" onClick={() => void fetchPage(1, false)}>
                  Try again
                </button>
              </>
            ) : (
              <p>No cards found{q ? ` for “${q}”` : ''}. Try another name or filter.</p>
            )}
          </div>
        )}

        {hasMore && (
          <div className="pdx-more">
            <button type="button" className="pdx-btn pdx-btn-load" disabled={loading} onClick={() => void fetchPage(page + 1, true)}>
              {loading ? 'Loading…' : 'Load more cards'}
            </button>
          </div>
        )}
      </section>

      {mounted && active && createPortal(
        <CardInspect card={active.card} from={active.from} hint={active.hint} onClose={() => setActive(null)} />,
        document.body,
      )}
    </div>
  );
}
