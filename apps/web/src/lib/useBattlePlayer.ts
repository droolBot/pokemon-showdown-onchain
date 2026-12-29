'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { cloneField, emptyField, interpret, type Field, type Fx, type SideId } from './battlePlayer';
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
  const [fx, setFx] = useState<Fx | null>(null);
  const [myId, setMyId] = useState<SideId>('p1');

  const sayRef = useRef(say);
  sayRef.current = say;
  const incoming = useRef<string[]>([]);
  const fieldRef = useRef<Field>(emptyField());
  const myIdRef = useRef<SideId>('p1');
  const pumping = useRef(false);
  const runId = useRef(0);
  const fxTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const typeText = useCallback((text: string, myRun: number) => new Promise<void>((resolve) => {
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
        setTimeout(resolve, Math.min(1100, 360 + text.length * 15));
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
    while (incoming.current.length && myRun === runId.current) {
      const ev = interpret(incoming.current.shift()!, fieldRef.current, myIdRef.current);
      setField(cloneField(fieldRef.current));
      if (ev.fx) {
        setFx({ ...ev.fx });
        clearTimeout(fxTimer.current);
        fxTimer.current = setTimeout(() => setFx(null), ev.fx.kind === 'hit' ? 480 : 820);
      }
      if (ev.sfx) playSfx(ev.sfx);
      if (ev.cry) playCry(ev.cry, 0.4);
      if (ev.text) await typeText(sayRef.current(ev.text, fieldRef.current, myIdRef.current), myRun);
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
    setLog(said.slice(-51)); setFx(null);
  }, []);
  useEffect(() => () => { runId.current++; }, []); // leaving the page stops the playback

  return { field, msg, typing, animating, log, fx, myId, feed, side, reset };
}
