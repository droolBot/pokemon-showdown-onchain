'use client';

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { Search, X } from 'lucide-react';
import { CardWall } from '@/components/CardWall';
import { Scan } from '@/components/Scan';
import { PageHero, PageShell } from '@/components/ui';
import { Overlay } from '@/components/ui/Overlay';
import { TYPE_COLORS } from '@/lib/battle';
import { cardNumber, usePokedex, type TcgCard } from '@/lib/usePokedex';
import './pokedex.css';

const FILTERS = [['all', 'All'], ['mega', 'Mega Evolution'], ['ex', 'Pokémon ex'], ['vmax', 'VMAX'], ['special', 'Special art']] as const;
/** the card game's names for four types the games call something else */
const GAME_TYPE: Record<string, string> = { Lightning: 'Electric', Darkness: 'Dark', Metal: 'Steel', Colorless: 'Normal' };
const typeColor = (t?: string) => TYPE_COLORS[GAME_TYPE[t!] ?? t!] ?? '#9099a1';
const STILL = '(max-width: 760px), (prefers-reduced-motion: reduce)'; // opens without the flight

/** One card, opened: it lifts out of the wall and turns once in the light, with what is printed on it beside it. */
function Opened({ card, from, onClose }: { card: TcgCard; from: HTMLElement | null; onClose: () => void }) {
  const pic = useRef<HTMLDivElement>(null);
  const turn = useRef<HTMLDivElement>(null);
  const [closing, setClosing] = useState(false);
  const still = () => !from || window.matchMedia(STILL).matches;
  /** where the card hangs on the wall, seen from where it is now */
  const onWall = () => {
    const a = from!.getBoundingClientRect(), b = pic.current!.getBoundingClientRect();
    return `translate(${a.left - b.left}px, ${a.top - b.top}px) scale(${a.width / b.width})`;
  };

  useLayoutEffect(() => {
    if (still()) return;
    from!.style.visibility = 'hidden';
    const fly = pic.current!.animate([{ transform: onWall() }, { transform: 'none' }], { duration: 560, easing: 'cubic-bezier(0.5, 0, 0.15, 1)' });
    const spin = turn.current!.animate(
      [0, -17, 13, -5, 0].map((y, i) => ({ '--ry': `${y}deg`, '--rx': `${[0, 6, -4, 2, 0][i]}deg`, '--gx': `${[50, 12, 86, 40, 50][i]}%`, '--light': [0, 1, 1, 0.6, 0][i] })) as unknown as Keyframe[],
      { delay: 560, duration: 2200, easing: 'ease-in-out' },
    );
    return () => { fly.cancel(); spin.cancel(); from!.style.visibility = ''; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const close = () => {
    if (closing) return;
    if (still()) return onClose();
    setClosing(true);
    pic.current!.animate([{ transform: 'none' }, { transform: onWall() }], { duration: 300, easing: 'cubic-bezier(0.4, 0, 0.2, 1)', fill: 'forwards' }).onfinish = onClose;
  };
  /** the card follows the mouse, and so does the light on it */
  const tilt = (e: React.PointerEvent) => {
    if (e.pointerType !== 'mouse') return;
    const r = pic.current!.getBoundingClientRect();
    const x = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), y = Math.min(1, Math.max(0, (e.clientY - r.top) / r.height));
    for (const [k, v] of [['--ry', `${(x - 0.5) * 22}deg`], ['--rx', `${(0.5 - y) * 16}deg`], ['--gx', `${x * 100}%`], ['--gy', `${y * 100}%`], ['--light', '1']] as const) turn.current!.style.setProperty(k, v);
  };

  const facts = [
    ['Set', card.set], ['Year', card.year], ['Number', cardNumber(card)], ['Rarity', card.rarity], ['Stage', card.stage], ['HP', card.hp], ['Illustrator', card.artist],
  ].filter(([, v]) => v);

  return (
    <Overlay className={closing ? 'pdx-open is-closing' : 'pdx-open'} label={card.name} onClose={close}>
      <div ref={pic} className="pdx-card" onPointerMove={tilt} onPointerLeave={() => turn.current?.removeAttribute('style')} style={{ '--t': typeColor(card.types?.[0]) } as React.CSSProperties}>
        <div ref={turn} className="pdx-turn"><Scan url={card.image} w={720} alt={`${card.name}, the whole card`} loading="eager" /><i aria-hidden /></div>
      </div>
      <div className="pdx-say">
        <h2>{card.name}</h2>
        {!!card.types?.length && <p>{card.types.map((t) => <span key={t} className="type" style={{ '--t': typeColor(t) } as React.CSSProperties}>{t}</span>)}</p>}
        <dl className="facts">{facts.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
        <Link href={`/market?q=${encodeURIComponent(card.name)}`} className="btn accent">Find it on the market</Link>
      </div>
      <button type="button" className="overlay-x" onClick={close} aria-label="Close"><X size={22} aria-hidden /></button>
    </Overlay>
  );
}

export default function PokedexPage() {
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState<string>('all');
  const [open, setOpen] = useState<{ card: TcgCard; from: HTMLElement | null } | null>(null);
  const found = usePokedex(q, filter);

  useEffect(() => {
    const asked = new URLSearchParams(window.location.search).get('q'); // a search that came with the link
    if (asked) setQ(asked.slice(0, 40));
  }, []);

  return (
    <PageShell>
      <PageHero title="Pokédex" subtitle="Real Pokémon cards from 1999 to today. Look one up before you buy or bet it." />
      <label className="search">
        <Search size={20} aria-hidden />
        <input className="input" type="search" enterKeyHint="search" placeholder="Search a Pokémon" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search cards by name" />
      </label>
      <div className="picks" role="group" aria-label="Kind of card">
        {FILTERS.map(([id, label]) => <button key={id} type="button" aria-pressed={filter === id} onClick={() => setFilter(id)}>{label}</button>)}
      </div>
      <p className="pdx-count muted" role="status">{found.total > 0 && found.cards.length > 0 && `${found.total.toLocaleString('en-US')} cards, oldest first`}</p>
      <CardWall found={found} name={q.trim()} onPick={(card, from) => setOpen({ card, from })} />
      {open && <Opened card={open.card} from={open.from} onClose={() => setOpen(null)} />}
    </PageShell>
  );
}
