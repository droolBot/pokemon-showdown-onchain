'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { blowFirst, cloneField, emptyField, interpret, type Field, type Fx, type SideId } from './battlePlayer';
import { playCry } from './cry';
import { getPrefs } from './prefs';
import { playSfx } from './sfx';

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/**
 * Plays battle protocol for BattleScreen, one line at a time: the field changes, its effect and sound
 * play, the message types itself out, then a pause. `feed` it lines as they arrive, `reset` it for a
 * new battle, or with the lines of one under way to be where it is at once. `side` says which side is
 * yours, `say` may reword a message (a wallet into a name).
 */
export function useBattlePlayer(say: (text: string, field: Field, me: SideId) => string = (text) => text) {
  const [field, setField] = useState<Field>(emptyField);
  const [msg, setMsg] = useState('');
  const [typing, setTyping] = useState(false);
  const [animating, setAnimating] = useState(false);
  const [log, setLog] = useState<string[]>([]);
  const [myId, setMyId] = useState<SideId>('p1');
  /** BattleScreen's: plays something at a speed, and says in how many ms it has happened */
  const stage = useRef<((fx: Fx, speed: number) => Promise<number>) | null>(null);

  const sayRef = useRef(say);
  sayRef.current = say;
  const incoming = useRef<string[]>([]);
  const fieldRef = useRef<Field>(emptyField());
  const myIdRef = useRef<SideId>('p1');
  const pumping = useRef(false);
  const runId = useRef(0);

  const typeText = useCallback((text: string, myRun: number, hold = Math.min(1100, 360 + text.length * 15)) => new Promise<void>((resolve) => {
    setLog((l) => [...l.slice(-50), text]);
    let i = 0;
    setTyping(true);
    setMsg('');
    const step = () => {
      if (myRun !== runId.current) { setTyping(false); resolve(); return; }
      i++;
      setMsg(text.slice(0, i));
      if (i >= text.length) {
        setTyping(false);
        setTimeout(resolve, hold);
      } else {
        setTimeout(step, 22);
      }
    };
    step();
  }), []);

  const pump = useCallback(async () => {
    if (pumping.current) return;
    pumping.current = true;
    setAnimating(true);
    const myRun = runId.current;
    // Battle text speed preference scales every pause (slow ↔ fast).
    const speed = getPrefs().battleSpeed;
    const factor = speed === 'fast' ? 0.55 : speed === 'slow' ? 1.4 : 1;
    const play = async (fx: Fx) => (await stage.current?.(fx, 1 / factor)) ?? 0;
    while (incoming.current.length && myRun === runId.current) {
      const power = blowFirst(incoming.current), line = incoming.current.shift()!;
      // whoever is standing goes back into its card before the next one comes out
      const out = line.match(/^\|(?:switch|drag)\|(p[12])/)?.[1] as SideId | undefined, leaving = out && fieldRef.current.active[out];
      if (leaving && !leaving.fainted) await sleep(await play({ side: out, kind: 'leave', mon: `${leaving.species} ${leaving.level}` }));
      const ev = interpret(line, fieldRef.current, myIdRef.current), text = ev.text && sayRef.current(ev.text, fieldRef.current, myIdRef.current);
      setField(cloneField(fieldRef.current));
      const attack = ev.fx?.kind === 'attack';
      if (attack && text) await typeText(text, myRun, 180 * factor); // first who uses what, then the move, then what it does
      if (myRun !== runId.current) return;
      const ms = ev.fx ? await play({ ...ev.fx, power }) : 0;
      if (myRun !== runId.current) return;
      if (ev.sfx) playSfx(ev.sfx, ev.fx?.type, ev.fx?.look);
      if (ev.cry) setTimeout(() => playCry(ev.cry!, 0.4), ev.fx?.kind === 'enter' ? ms * 0.8 : 0);
      await Promise.all([text && !attack ? typeText(text, myRun) : undefined, sleep(ms)]);
      if (ev.delay) await sleep(ev.delay * factor);
    }
    if (myRun !== runId.current) return; // a reset took over
    pumping.current = false;
    if (incoming.current.length === 0) setAnimating(false);
  }, [typeText]);

  const feed = useCallback((lines: string[]) => { incoming.current.push(...lines); void pump(); }, [pump]);
  const side = useCallback((id: SideId) => { myIdRef.current = id; setMyId(id); }, []);
  const reset = useCallback((past: string[] = []) => {
    runId.current++;
    incoming.current = [];
    pumping.current = false;
    fieldRef.current = emptyField();
    const said = past.flatMap((line) => {
      const { text } = interpret(line, fieldRef.current, myIdRef.current);
      return text ? [sayRef.current(text, fieldRef.current, myIdRef.current)] : [];
    });
    setField(cloneField(fieldRef.current));
    setMsg(''); setTyping(false); setAnimating(false);
    setLog(said.slice(-51));
  }, []);
  useEffect(() => () => { runId.current++; }, []); // leaving the page stops the playback

  return { field, msg, typing, animating, log, stage, myId, feed, side, reset };
}
