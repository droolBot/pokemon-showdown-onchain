'use client';

import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type RefObject } from 'react';
import { ScrollText, Volume2, VolumeX, X } from 'lucide-react';
import type { Cast } from '@battler/core';
import type { Field, Fx, PlayMon, PreviewMon, SideId } from '@/lib/battlePlayer';
import { monSprite, speciesOfDetails, statusLabel, TYPE_COLORS } from '@/lib/battle';
import { playCry } from '@/lib/cry';
import { playSfx } from '@/lib/sfx';
import { getPrefs, setPref } from '@/lib/prefs';
import { Fighter } from '@/components/Fighter';
import { Arena } from './Room';
import { Stage } from './stage';
import { fetchCard } from './summon';

/**
 * The battle, framed as the games frame it: your Pokémon close and from behind, under the warm light, theirs
 * across from it under the cool one, and the pot between you. What moves in there is the stage's (stage.ts);
 * this is who they are, what is said, and under it your four moves and your team.
 */
/* eslint-disable @typescript-eslint/no-explicit-any */ // the sim's request is dynamic JSON

/** Follow a number the way an HP bar empties; jumps when `key` changes. */
function useDrain(target: number, key: string): number {
  const [v, setV] = useState(target);
  const at = useRef({ v: target, key });
  useEffect(() => {
    if (at.current.key !== key) { at.current = { v: target, key }; setV(target); return; }
    const from = at.current.v, t0 = performance.now();
    if (from === target) return;
    let raf = requestAnimationFrame(function step(now) {
      const p = Math.min(1, Math.max(0, now - t0) / 700);
      at.current.v = from + (target - from) * (1 - (1 - p) ** 3);
      setV(at.current.v);
      if (p < 1) raf = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(raf);
  }, [target, key]);
  return v;
}

function Bar({ pct }: { pct: number }) {
  return (
    <span className={`bs-hp ${pct > 50 ? 'hi' : pct > 20 ? 'mid' : 'low'}`} role="img" aria-label={`${Math.round(pct)}% HP`}>
      <i style={{ transform: `scaleX(${pct / 100})` }} />
    </span>
  );
}

type Mate = 'ok' | 'hurt' | 'out' | 'none';

/** Who is on the field, how much HP they have left, and how many are still standing behind them. */
function Plate({ mon, team, mine, name }: { mon?: PlayMon; team: Mate[]; mine: boolean; name: string }) {
  const pct = useDrain(mon?.hpPct ?? 100, mon ? mon.ident + mon.species : '');
  const left = team.filter((s) => s === 'ok' || s === 'hurt').length;
  return (
    <div className={`bs-plate ${mine ? 'is-a' : 'is-b'}`}>
      <span className="bs-who">{name}<span className="bs-team" role="img" aria-label={`${left} Pokémon left`}>{team.map((s, i) => <i key={i} className={s} />)}</span></span>
      {mon ? (
        <>
          <span className="bs-name"><b>{mon.species}</b>{mon.status && <em className={`st-${mon.status}`}>{statusLabel(mon.status)}</em>}<small>Lv {mon.level}</small></span>
          <Bar pct={pct} />
          <span className="bs-num">{mine ? `${Math.ceil((pct / 100) * mon.maxHp)} / ${mon.maxHp} HP` : `${Math.ceil(pct)}%`}</span>
        </>
      ) : null}
    </div>
  );
}

/** The card behind "species level"; a Pokémon that has changed its form still has the one it came with. */
const cardOf = (team: Cast | undefined, mon = '') => team?.[mon] ?? team?.[Object.keys(team).find((k) => k.split(/[-\s]/)[0] === mon.split(/[-\s]/)[0]) ?? ''];

export interface BattleResult { won: boolean | null; lines: string[]; record?: string }

export function BattleScreen({ field, myId, cast, stage, msg, animating, secs, names, pot, request, waitText, result, log, onChoose, onLeave }: {
  field: Field; myId: SideId; /** both teams' cards */ cast: Record<SideId, Cast> | null; /** where the playback finds the stage */ stage: RefObject<((fx: Fx, speed: number) => Promise<number>) | null>; msg: string; animating: boolean; secs: number | null;
  names: { me: string; foe: string }; /** what is staked, "0.1 SOL" or a card */ pot?: string;
  request: any | null; waitText: string; result: BattleResult | null; log: string[];
  onChoose: (choice: string) => void; onLeave: () => void;
}) {
  const foeId: SideId = myId === 'p1' ? 'p2' : 'p1';
  const me = field.active[myId], foe = field.active[foeId];
  const [swapping, setSwapping] = useState(false); // phones: the team is big only while you pick from it
  const [reading, setReading] = useState(false);
  const [muted, setMuted] = useState(false);
  const set = useRef<HTMLDivElement>(null);
  const live = useRef<Stage>(null);
  const root = useRef<HTMLDivElement>(null);
  const cards = useRef(cast); cards.current = cast;
  const logEnd = useRef<HTMLDivElement>(null);
  useEffect(() => setMuted(getPrefs().muteSound), []);
  useEffect(() => setSwapping(false), [request]);
  useEffect(() => {
    const s = live.current = new Stage(set.current!, getPrefs().reduceMotion || window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    stage.current = async (fx, speed) => {
      const who = cardOf(cards.current?.[fx.side], fx.mon);
      if (fx.kind === 'enter' && who?.card) await Promise.race([fetchCard(who.card), new Promise((r) => setTimeout(r, 1500))]); // (a card is thrown once we have its picture)
      s.speed = speed; return s.play(fx, fx.side === myId, who) / speed;
    };
    return () => { stage.current = null; s.stop(); };
  }, [stage, myId]);
  const over = !!result && !animating;
  useEffect(() => { if (over) live.current?.end(result.won); if (over && result.won) playSfx('win'); }, [over]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { live.current?.weather(field.weather); }, [field.weather, myId]);
  // whatever was missed on the way (a hidden tab, a battle you came back to), between turns the stage shows what is so
  useEffect(() => { if (!animating) live.current?.settle(!!me?.fainted, !!foe?.fainted); }, [animating, me?.ident, foe?.ident, me?.fainted, foe?.fainted, myId]);
  // the cards that can be thrown later and the sprites that come out of them are fetched now
  useEffect(() => { fetchCard(); for (const team of Object.values(cast ?? {})) for (const { card } of Object.values(team)) if (card) fetchCard(card); }, [cast, myId]);
  const mates = (request?.side?.pokemon ?? []).map((p: any) => speciesOfDetails(p.details)).join(), foes = field.preview[foeId].map((p) => p.species).join();
  useEffect(() => { for (const [names, mine] of [[mates, true], [foes, false]] as const) for (const n of names.split(',').filter(Boolean)) new Image().src = monSprite(n, mine); }, [mates, foes]);
  useLayoutEffect(() => { if (reading) logEnd.current?.scrollIntoView({ block: 'nearest' }); }, [reading, log]);

  // moves and team only come with a request: the last ones stay up, switched off, while a turn plays
  const held = useRef<{ moves: any[]; bench: any[] }>({ moves: [], bench: [] });
  const active = request?.active?.[0];
  if (active?.moves) held.current.moves = active.moves;
  if (request?.side?.pokemon) held.current.bench = request.side.pokemon;
  const { moves, bench } = held.current;
  const mustSwitch = Array.isArray(request?.forceSwitch) && request.forceSwitch.some(Boolean);
  const trapped = !!(active?.trapped || active?.maybeTrapped);
  const preview = !!request?.teamPreview;
  const ready = !animating && !!request && !request.wait && !result;
  const canMove = ready && !mustSwitch && !preview && !!active;
  const canSwitch = ready && (mustSwitch || preview || (canMove && !trapped));

  const theirs = field.preview[foeId].length || (field.turn > 0 ? 6 : 0); // no dots until their team is known
  const team = {
    mine: Array.from({ length: 6 }, (_, i): Mate => { const c = bench[i]?.condition as string | undefined; return !c ? 'none' : c.includes('fnt') ? 'out' : / (brn|par|slp|frz|psn|tox)/.test(c) ? 'hurt' : 'ok'; }),
    foe: Array.from({ length: 6 }, (_, i): Mate => (i < field.fainted[foeId].length ? 'out' : i < theirs ? 'ok' : 'none')),
  };

  // your turn: the first thing you can press takes the focus, and arrow keys move it from there
  useEffect(() => {
    if (!ready || !window.matchMedia('(hover: hover)').matches) return;
    root.current?.querySelector<HTMLButtonElement>('.bs-deck button:not(:disabled)')?.focus({ preventScroll: true });
  }, [ready, request]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!root.current || (e.target instanceof HTMLElement && /INPUT|TEXTAREA|SELECT/.test(e.target.tagName))) return;
      const seen = root.current.getBoundingClientRect(); // on a page that scrolls, the keys go back to the page once the battle is out of sight
      if (seen.bottom < 0 || seen.top > window.innerHeight) return;
      if (e.key === 'Escape') { setReading(false); setSwapping(false); return; }
      const dir = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[e.key];
      if (!dir) return;
      const items = [...root.current.querySelectorAll<HTMLElement>('.bs-deck :is(button:not(:disabled), a)')];
      const here = items.find((b) => b === document.activeElement);
      if (!items.length) return;
      e.preventDefault();
      if (!here) { items[0]!.focus({ preventScroll: true }); return; }
      const mid = (b: HTMLElement) => { const r = b.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2] as const; };
      const [x, y] = mid(here);
      const next = items.filter((b) => b !== here).map((b) => { const [bx, by] = mid(b), along = (bx - x) * dir[0]! + (by - y) * dir[1]!, off = Math.abs((bx - x) * dir[1]!) + Math.abs((by - y) * dir[0]!); return { b, along, d: along + off * 2 }; })
        .filter((c) => c.along > 4).sort((a, b) => a.d - b.d)[0];
      if (next) { playSfx('cursor'); next.b.focus({ preventScroll: true }); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const line = over ? result.lines[0] ?? ''
    : ready && secs != null && secs <= 10 ? 'Pick now, time is almost up'
    : canSwitch && preview ? 'Who goes first?' : canSwitch && mustSwitch ? 'Who do you send out?'
    : canMove ? `What will ${me?.species ?? 'your Pokémon'} do?` : msg || waitText;
  const pickMate = (i: number) => onChoose(preview ? `team ${[i, ...bench.map((_, k) => k).filter((k) => k !== i)].map((k) => k + 1).join('')}` : `switch ${i + 1}`);

  return (
    <div className="bs" ref={root}>
      <div className="bs-stage" ref={set}>
        <Arena />
        <canvas className="bs-gl" aria-hidden />
        <canvas className="bs-low" aria-hidden />
        <div className="bs-mon is-b">{foe && <Fighter key={foe.ident + foe.species} species={foe.species} alt={foe.species} />}</div>
        <div className="bs-pot">{pot && !over && <p className={animating ? 'is-away' : undefined}><b>{pot}</b> in escrow</p>}</div>
        <div className="bs-mon is-a">{me && <Fighter key={me.ident + me.species} species={me.species} back alt={me.species} />}</div>
        <canvas className="bs-fx" aria-hidden />
        <Plate mon={me} team={team.mine} mine name={names.me} />
        <Plate mon={foe} team={team.foe} mine={false} name={names.foe} />
        {field.turn > 0 && !over && (
          <div className="bs-clock">
            {secs != null && <b className={secs <= 10 ? 'is-low' : undefined}>{Math.floor(secs / 60)}:{String(secs % 60).padStart(2, '0')}</b>}
            <span>Turn {field.turn}</span>
          </div>
        )}
        <p className={`bs-line${over ? ' is-end' : ''}`} style={over ? { '--w': Math.max(...line.split(' ').map((w) => w.length)) } as CSSProperties : undefined} aria-live="polite">{line}</p>
        <div className="bs-tools">
          <button type="button" aria-pressed={reading} aria-label="Battle log" title="Battle log" onClick={() => setReading(!reading)}><ScrollText size={19} /></button>
          <button type="button" aria-pressed={muted} aria-label="Mute the sound" title={muted ? 'Sound is off' : 'Sound is on'} onClick={() => { setPref('muteSound', !muted); setMuted(!muted); }}>{muted ? <VolumeX size={19} /> : <Volume2 size={19} />}</button>
        </div>
        {reading && (
          <div className="bs-log" role="region" aria-label="Battle log" tabIndex={0}>
            <button type="button" aria-label="Close the log" onClick={() => setReading(false)}><X size={18} /></button>
            {log.map((l, i) => <p key={i}>{l}</p>)}<div ref={logEnd} />
          </div>
        )}
      </div>

      {over ? (
        <div className="bs-deck bs-end">
          <p>{result.lines.slice(1).join(' ')}</p>
          {result.record && <a className="btn" href={`https://explorer.solana.com/address/${result.record}/anchor-account?cluster=devnet`} target="_blank" rel="noopener noreferrer">See the record on Solana</a>}
          <button type="button" className="btn accent" onClick={() => { playSfx('select'); onLeave(); }}>Back to the lobby</button>
        </div>
      ) : (
        <div className={`bs-deck${mustSwitch || preview || swapping ? ' is-picking' : ''}`}>
          {moves.length > 0 && !preview && (
            <div className="bs-moves" role="group" aria-label="Moves">
              {moves.map((m, i) => (
                <button key={m.id ?? m.move} type="button" disabled={!canMove || !!m.disabled || m.pp === 0} style={{ ['--t' as string]: TYPE_COLORS[m.type ?? ''] }}
                  onClick={() => { playSfx('select'); onChoose(`move ${i + 1}`); }}>
                  <b>{m.move}</b>
                  <span>{m.type && <i>{m.type}</i>}{m.maxpp != null && <em className={m.pp <= m.maxpp / 4 ? 'low' : undefined}>{m.pp}/{m.maxpp} PP</em>}</span>
                </button>
              ))}
            </div>
          )}
          {bench.length > 1 && (
            <div className="bs-bench" role="group" aria-label={preview ? 'Choose who goes first' : 'Switch to'}>
              {bench.map((p, i) => {
                const sp = speciesOfDetails(p.details), cond = String(p.condition ?? ''), out = cond.includes('fnt');
                const [hp, max] = cond.split(' ')[0]!.split('/').map(Number);
                return (
                  <button key={i} type="button" className={p.active && !preview ? 'is-active' : undefined} disabled={!canSwitch || (!preview && (out || p.active))}
                    title={trapped && !out && !p.active ? 'Your Pokémon can’t switch out this turn' : undefined}
                    onClick={() => { playSfx('select'); playCry(sp.toLowerCase().replace(/[^a-z0-9]/g, ''), 0.4); pickMate(i); }}>
                    <Fighter species={sp} small />
                    <span><b>{sp}</b><small>{out ? 'Fainted' : p.active && !preview ? 'In battle' : `Lv ${String(p.details ?? '').match(/L(\d+)/)?.[1] ?? 100}`}</small></span>
                    <Bar pct={out || !max ? 0 : ((hp ?? 0) / max) * 100} />
                  </button>
                );
              })}
            </div>
          )}
          {bench.length > 1 && !mustSwitch && !preview && <button type="button" className="bs-swap" disabled={!canSwitch} onClick={() => setSwapping(!swapping)}>{swapping ? 'Back to moves' : 'Switch Pokémon'}</button>}
          {preview && field.preview[foeId].length > 0 && <Foes mons={field.preview[foeId]} name={names.foe} />}
        </div>
      )}
    </div>
  );
}

/** Before the first turn both teams are shown. */
function Foes({ mons, name }: { mons: PreviewMon[]; name: string }) {
  return (
    <div className="bs-foes">
      <span>{name} brings</span>
      {mons.map((m, i) => <span key={i} className="bs-foe"><Fighter species={m.species} small />{m.species}<small>Lv {m.level}</small></span>)}
    </div>
  );
}
