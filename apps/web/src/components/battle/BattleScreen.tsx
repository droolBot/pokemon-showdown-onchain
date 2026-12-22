'use client';

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { Field, Fx, PlayMon, PreviewMon, SideId } from '@/lib/battlePlayer';
import { iconSprite, monSprite, speciesOfDetails, statusLabel, TYPE_COLORS } from '@/lib/battle';
import { playCry } from '@/lib/cry';
import { playSfx } from '@/lib/sfx';
import { getPrefs, setPref } from '@/lib/prefs';
import { playFx } from './attackFx';
import './battle.css';

/**
 * The battle, drawn as one 240x160 handheld screen (battle.css scales it by --u): the scene with both
 * Pokémon and their HP boxes, the message window, and the menus over it. On phones the menus drop
 * below the screen and get big, the way a second screen would hold them.
 */
/* eslint-disable @typescript-eslint/no-explicit-any */ // the sim's request is dynamic JSON
const PLACES = ['meadow', 'sea', 'stadium', 'desert', 'cave', 'snow'];
export const placeOf = (roomId: string | null) => PLACES[[...(roomId ?? '')].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7) % PLACES.length]!;

const id = (species: string) => species.toLowerCase().replace(/[^a-z0-9]/g, '');
/** long names shrink to fit, as nothing in these boxes wraps */
const fit = (text: string, room: number): React.CSSProperties => ({ ['--fit' as string]: Math.min(1, room / text.length) });

/** Follow a number with a stepped drain, the way an HP bar empties; jumps when `key` changes. */
function useDrain(target: number, key: string): number {
  const [v, setV] = useState(target);
  const at = useRef({ v: target, key });
  useEffect(() => {
    if (at.current.key !== key) { at.current = { v: target, key }; setV(target); return; }
    const from = at.current.v, t0 = performance.now();
    if (from === target) return;
    const t = window.setInterval(() => {
      const p = Math.min(1, (performance.now() - t0) / 700);
      at.current.v = from + (target - from) * p;
      setV(at.current.v);
      if (p === 1) window.clearInterval(t);
    }, 40);
    return () => window.clearInterval(t);
  }, [target, key]);
  return v;
}

function Bar({ pct }: { pct: number }) {
  return (
    <span className="bs-hp" role="img" aria-label={`${Math.round(pct)}% HP`}>
      <i>HP</i><s><b className={pct > 50 ? 'hi' : pct > 20 ? 'mid' : 'low'} style={{ width: `${pct}%` }} /></s>
    </span>
  );
}

function HpBox({ mon, mine, time, children }: { mon: PlayMon; mine: boolean; time?: number | null; children?: React.ReactNode }) {
  const pct = useDrain(mon.hpPct, mon.ident + mon.species);
  const name = mon.species.toUpperCase();
  return (
    <div className={`bs-box ${mine ? 'mine' : 'foe'}`}>
      <span className="bs-name" style={fit(name, 9)}>{name}{mon.gender && <em className={mon.gender}>{mon.gender === 'M' ? '♂' : '♀'}</em>}</span>
      <span className="bs-lv">Lv{mon.level}</span>
      {mon.status && <span className={`bs-status st-${mon.status}`}>{statusLabel(mon.status)}</span>}
      <Bar pct={pct} />
      {mine && <span className="bs-num">{Math.ceil((pct / 100) * mon.maxHp)}/{String(mon.maxHp).padStart(3, ' ')}</span>}
      {children}
      {mine && <span className="bs-time" title="Time left for your move"><b style={{ width: `${((time ?? 60) / 60) * 100}%` }} /></span>}
    </div>
  );
}

function Mon({ mon, mine, fx }: { mon: PlayMon; mine: boolean; fx?: Fx['kind'] }) {
  const src = monSprite(mon.species, mine);
  return (
    <div className={`bs-mon ${mine ? 'mine' : 'foe'}${mon.fainted ? ' is-out' : ''}${fx ? ` is-${fx}` : ''}`}>
      <span className="bs-ball" /><span className="bs-flash" />
      {src && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt={mon.species} onLoad={(e) => e.currentTarget.style.setProperty('--w', String(e.currentTarget.naturalWidth))} />
      )}
    </div>
  );
}

function Balls({ states, mine }: { states: ('ok' | 'hurt' | 'out' | 'none')[]; mine: boolean }) {
  return <span className={`bs-balls ${mine ? 'mine' : 'foe'}`} role="img" aria-label={`${states.filter((s) => s === 'ok' || s === 'hurt').length} Pokémon left`}>{states.map((s, i) => <i key={i} className={s} />)}</span>;
}

/** A menu line. Pointing at it (mouse or arrow keys) moves the cursor there, so focus is the cursor. */
function Item({ children, onPick, first, ...rest }: { children: React.ReactNode; onPick: () => void; first?: boolean } & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  const ref = useRef<HTMLButtonElement>(null);
  useEffect(() => { if (first && window.matchMedia('(hover: hover)').matches) ref.current?.focus({ preventScroll: true }); }, [first]);
  return (
    <button ref={ref} type="button" {...rest} onMouseEnter={(e) => e.currentTarget.focus({ preventScroll: true })}
      onFocus={(e) => { playSfx('cursor'); rest.onFocus?.(e); }} onClick={() => { playSfx('select'); onPick(); }}>
      {children}
    </button>
  );
}

export interface BattleResult { won: boolean | null; lines: string[]; record?: string }

export function BattleScreen({ field, myId, fx, msg, typing, animating, secs, place, foeSprite, request, waitText, result, log, onChoose, onLeave, leaveText = 'BACK TO ARENA' }: {
  field: Field; myId: SideId; fx: Fx | null; msg: string; typing: boolean; animating: boolean; secs: number | null;
  place: string; foeSprite: string | null; request: any | null; waitText: string; result: BattleResult | null; log: string[];
  onChoose: (choice: string) => void; onLeave: () => void; leaveText?: string;
}) {
  const foeId: SideId = myId === 'p1' ? 'p2' : 'p1';
  const me = field.active[myId], foe = field.active[foeId];
  const [view, setView] = useState<'main' | 'moves' | 'party' | 'log'>('main');
  const [aim, setAim] = useState(0); // the move under the cursor
  const [muted, setMuted] = useState(false);
  const canvas = useRef<HTMLCanvasElement>(null);
  const root = useRef<HTMLDivElement>(null);
  const logEnd = useRef<HTMLDivElement>(null);
  useEffect(() => setMuted(getPrefs().muteSound), []);
  useEffect(() => { setView('main'); setAim(0); }, [request]);
  useEffect(() => {
    if (!fx || fx.kind === 'hit' || !canvas.current || getPrefs().reduceMotion || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    return playFx(canvas.current, fx, fx.side === myId);
  }, [fx, myId]);
  const over = !!result && !animating;
  useEffect(() => { if (over && result?.won) playSfx('win'); }, [over]); // eslint-disable-line react-hooks/exhaustive-deps
  useLayoutEffect(() => { if (view === 'log') logEnd.current?.scrollIntoView({ block: 'nearest' }); }, [view]);

  const active = request?.active?.[0];
  // the bench is only sent with a request: keep the last one, so the ball counters stay up while a turn plays
  const lastBench = useRef<any[]>([]);
  if (request?.side?.pokemon) lastBench.current = request.side.pokemon;
  const bench = lastBench.current;
  const moves: any[] = active?.moves ?? [];
  const mustSwitch = Array.isArray(request?.forceSwitch) && request.forceSwitch.some(Boolean);
  const trapped = !!(active?.trapped || active?.maybeTrapped);
  const preview = !!request?.teamPreview;
  const ready = !animating && !!request && !request.wait && !result;
  const picking = ready && (mustSwitch || preview || view === 'party');
  const choosing = ready && !picking && !!active;

  const team = field.preview[foeId].length || 6;
  const balls = {
    mine: Array.from({ length: 6 }, (_, i) => { const c = bench[i]?.condition as string | undefined; return !c ? 'none' as const : c.includes('fnt') ? 'out' as const : / (brn|par|slp|frz|psn|tox)/.test(c) ? 'hurt' as const : 'ok' as const; }),
    foe: Array.from({ length: 6 }, (_, i) => (i < field.fainted[foeId].length ? 'out' as const : i < team ? 'ok' as const : 'none' as const)),
  };

  // arrow keys move the cursor to the nearest line that way; Escape or X goes back
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!root.current || (e.target instanceof HTMLElement && /INPUT|TEXTAREA|SELECT/.test(e.target.tagName))) return;
      const seen = root.current.getBoundingClientRect(); // on a page that scrolls, the keys go back to the page once the battle is out of sight
      if (seen.bottom < 0 || seen.top > window.innerHeight) return;
      if (e.key === 'Escape' || e.key === 'x' || e.key === 'Backspace') { root.current.querySelector<HTMLButtonElement>('[data-back]')?.click(); return; }
      const dir = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[e.key];
      if (!dir) return;
      const items = [...root.current.querySelectorAll<HTMLElement>('.bs-menu button:not(:disabled), .bs-menu a, .bs-party button:not(:disabled)')];
      const here = items.find((b) => b === document.activeElement);
      if (!items.length) return;
      e.preventDefault();
      if (!here) { items[0]!.focus({ preventScroll: true }); return; }
      const mid = (b: HTMLElement) => { const r = b.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2] as const; };
      const [x, y] = mid(here);
      const next = items.filter((b) => b !== here).map((b) => { const [bx, by] = mid(b), along = (bx - x) * dir[0]! + (by - y) * dir[1]!, off = Math.abs((bx - x) * dir[1]!) + Math.abs((by - y) * dir[0]!); return { b, along, d: along + off * 2 }; })
        .filter((c) => c.along > 4).sort((a, b) => a.d - b.d)[0];
      next?.b.focus({ preventScroll: true });
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const cur = moves[aim] ?? moves[0];
  const line = result && !animating ? result.lines.join(' ') : picking ? (preview ? 'Who goes first?' : mustSwitch ? 'Send out which Pokémon?' : 'Switch to which Pokémon?')
    : choosing ? `What will ${(me?.species ?? '').toUpperCase()} do?` : msg || waitText;

  return (
    <div className="bs" ref={root}>
      <div className={`bs-screen${fx?.kind === 'hit' ? ' is-shaking' : ''}`} data-place={place}>
        <div className="bs-scene" style={{ backgroundImage: `url(/art/game/bg-${place}.png)` }}>
          {fx?.kind === 'attack' && fx.cat === 's' && <span className="bs-dim" style={{ background: TYPE_COLORS[fx.type ?? ''] }} />}
          <span className="bs-pad foe" style={{ backgroundImage: `url(/art/game/pad-${place}.png)` }} />
          <span className="bs-pad mine" style={{ backgroundImage: `url(/art/game/pad-${place}.png)` }} />
          {!foe && foeSprite && (
            // eslint-disable-next-line @next/next/no-img-element
            <img className="bs-trainer" src={foeSprite} alt="" />
          )}
          {foe && <Mon key={`f${foe.ident}${foe.species}`} mon={foe} mine={false} fx={fx?.side === foeId ? fx.kind : undefined} />}
          {me && <Mon key={`m${me.ident}${me.species}`} mon={me} mine fx={fx?.side === myId ? fx.kind : undefined} />}
          <canvas ref={canvas} className="bs-fx" width={240} height={112} aria-hidden />
          {foe && <HpBox key={`fb${foe.ident}`} mon={foe} mine={false} />}
          {me && <div className={choosing ? 'bs-bob' : undefined}><HpBox key={`mb${me.ident}`} mon={me} mine time={secs}><Balls states={balls.mine} mine /></HpBox></div>}
          {(foe || preview) && <Balls states={balls.foe} mine={false} />}
          <span className="bs-wipe" aria-hidden />
        </div>
        <div className="bs-text" aria-live="polite">
          <p>{line}</p>
          {!typing && animating && msg && <i className="bs-next">▼</i>}
        </div>
      </div>

      {choosing && view === 'main' && (
        <div className="bs-menu bs-main" role="menu">
          <Item first onPick={() => setView('moves')}>FIGHT</Item>
          <Item onPick={() => setView('party')} disabled={trapped} title={trapped ? 'It can’t switch out this turn' : undefined}>POKéMON</Item>
          <Item onPick={() => setView('log')}>LOG</Item>
          <Item onPick={() => { setPref('muteSound', !muted); setMuted(!muted); }}>{muted ? 'SOUND OFF' : 'SOUND ON'}</Item>
        </div>
      )}
      {choosing && view === 'moves' && (
        <div className="bs-menu bs-moves" role="menu">
          <div className="bs-moves-list">
            {moves.map((m, i) => (
              <Item key={m.id ?? m.move} first={i === 0} disabled={!!m.disabled || m.pp === 0} onFocus={() => setAim(i)} style={{ ...fit(m.move, 11.5), ['--type' as string]: TYPE_COLORS[m.type ?? ''] ?? '#888' }}
                onPick={() => onChoose(`move ${i + 1}`)}>
                {String(m.move).toUpperCase()}<small>{m.type} · PP {m.pp}</small>
              </Item>
            ))}
          </div>
          <div className="bs-pp">
            <span>PP <b className={cur && cur.pp <= cur.maxpp / 4 ? 'low' : undefined}>{cur?.pp ?? 0}/{cur?.maxpp ?? 0}</b></span>
            <span className="bs-type" style={{ background: TYPE_COLORS[cur?.type ?? ''] ?? '#888' }}>{String(cur?.type ?? '').toUpperCase()}</span>
          </div>
          <button type="button" className="bs-back" data-back onClick={() => setView('main')}>BACK</button>
        </div>
      )}
      {view === 'log' && !picking && (
        <div className="bs-menu bs-log">
          <div>{log.map((l, i) => <p key={i}>{l}</p>)}<div ref={logEnd} /></div>
          <button type="button" className="bs-back" data-back autoFocus onClick={() => setView('main')}>BACK</button>
        </div>
      )}
      {picking && (
        <Party bench={bench} foe={preview ? field.preview[foeId] : undefined} lead={preview}
          onPick={(i) => onChoose(preview ? `team ${[i, ...bench.map((_, k) => k).filter((k) => k !== i)].map((k) => k + 1).join('')}` : `switch ${i + 1}`)}
          onBack={mustSwitch || preview ? undefined : () => setView('main')} text={line} />
      )}
      {result && !animating && (
        <div className="bs-menu bs-end">
          {result.record && <a href={`https://explorer.solana.com/address/${result.record}/anchor-account?cluster=devnet`} target="_blank" rel="noopener noreferrer" onMouseEnter={(e) => e.currentTarget.focus({ preventScroll: true })}>SEE THE RECORD</a>}
          <Item first onPick={onLeave}>{leaveText}</Item>
        </div>
      )}
    </div>
  );
}

/** The party screen: whoever leads is big on the left, the rest line up on the right. */
function Party({ bench, foe, lead, text, onPick, onBack }: { bench: any[]; foe?: PreviewMon[]; lead: boolean; text: string; onPick: (i: number) => void; onBack?: () => void }) {
  return (
    <div className="bs-party">
      {bench.map((p, i) => {
        const sp = speciesOfDetails(p.details), name = sp.toUpperCase();
        const [hp, max] = String(p.condition ?? '').split(' ')[0]!.split('/').map(Number);
        const out = String(p.condition ?? '').includes('fnt');
        return (
          <Item key={p.ident ?? i} first={lead ? i === 0 : i === bench.findIndex((b) => !b.active && !String(b.condition).includes('fnt'))}
            className={`bs-slot${out ? ' is-out' : ''}`} disabled={!lead && (out || p.active)} onPick={() => { playCry(id(sp), 0.4); onPick(i); }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={iconSprite(sp)} alt="" />
            <span className="n" style={fit(name, 9)}>{name}</span>
            <span className="l">Lv{String(p.details ?? '').match(/L(\d+)/)?.[1] ?? 100}</span>
            <Bar pct={out || !max ? 0 : ((hp ?? 0) / max) * 100} />
            <span className="h">{out ? 'OUT' : `${hp}/${max}`}</span>
          </Item>
        );
      })}
      {foe && foe.length > 0 && (
        <div className="bs-foes" aria-label="Their team">
          <span>FOE</span>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {foe.map((m, i) => <img key={i} src={iconSprite(m.species)} alt={m.species} title={`${m.species} Lv${m.level}`} />)}
        </div>
      )}
      <p className="bs-party-text">{text}</p>
      {onBack && <button type="button" className="bs-back" data-back onClick={onBack}>CANCEL</button>}
    </div>
  );
}
