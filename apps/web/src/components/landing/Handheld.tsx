'use client';

import { useEffect, useRef, useState } from 'react';
import { cardImage } from './cards';
import type { Console3D } from './handheldScene';

/**
 * The hero's handheld, a 3D model (handheldScene.ts) running one small app for each thing the site does:
 * what the app is about stands up out of the top screen, and the bottom screen is its menu. It goes
 * through them by itself; the menu, the pad and the four buttons pick one.
 */
const APPS = [
  { id: 'cards', name: 'Your cards', say: 'Each card is an NFT in your own wallet.' },
  { id: 'escrow', name: 'Escrow', say: 'Both stakes are locked before the first move.', after: 'The winner takes both.' },
  { id: 'record', name: 'Battle record', say: 'Every move is saved on Solana.' },
  { id: 'coin', name: 'Launchpad', say: 'Half of a coin\u2019s trading fees buy its card.' },
] as const;
/** the hand behind the lid, left to right; the middle one goes in first */
const HAND = ['base1-2', 'swsh7-215', 'base1-15', 'base1-4', 'swsh7-218', 'base1-10', 'sv8-238'];
/** from the record of a battle played on devnet */
const MOVES = ['P1 Charizard used Air Slash', 'P2 Mewtwo couldn\u2019t move', 'P1 Charizard used Air Slash', 'P2 Mewtwo fainted', 'P2 sent out Dragonite'];

function Typed({ text }: { text: string }) {
  const [n, setN] = useState(0);
  useEffect(() => {
    if (n >= text.length) return;
    const t = setTimeout(() => setN(n + 1), 24);
    return () => clearTimeout(t);
  }, [n, text]);
  return <>{text.slice(0, n)}</>;
}

export function Handheld() {
  const root = useRef<HTMLDivElement>(null);
  const shell = useRef<HTMLCanvasElement>(null);
  const front = useRef<HTMLCanvasElement>(null);
  const top = useRef<HTMLDivElement>(null);
  const low = useRef<HTMLDivElement>(null);
  const pick = useRef<(k: number) => void>(() => {});
  const [{ k, n }, setAt] = useState({ k: 0, n: 0 }); // the app, and how many of its cues have gone by

  useEffect(() => {
    const el = root.current!;
    let gone = false, turn = 0, now = 0, scene: Console3D | undefined;
    const wait = (s: number) => new Promise((r) => { setTimeout(r, s * 1000); });
    (async () => {
      const { mountConsole, CUES } = await import('./handheldScene');
      if (gone) return;
      const play = async (app: number, card?: number) => {
        if (scene && card !== undefined) scene.first = card;
        const me = ++turn, cue = (i: number) => { if (me === turn && !gone) setAt({ k: app, n: i }); };
        now = app;
        cue(0);
        if (scene) await scene.show(app, cue);
        else for (const [i, at] of CUES[app]!.entries()) { await wait(at - (CUES[app]![i - 1] ?? 0)); cue(i + 1); }
        if (me !== turn || gone) return;
        scene?.press('pad');
        void play((app + 1) % APPS.length, scene && app === APPS.length - 1 ? (scene.first + 3) % HAND.length : undefined);
      };
      try {
        scene = mountConsole(
          { root: el, canvas: shell.current!, pop: front.current!, top: top.current!, low: low.current! },
          HAND.map((id) => cardImage(id, 480)),
          window.matchMedia('(prefers-reduced-motion: reduce)').matches,
          (step) => void play((now + step + APPS.length) % APPS.length),
          (card) => void play(0, card),
        );
      } catch { el.classList.add('is-flat', 'is-on'); }
      pick.current = (app) => { scene?.press('buttons'); void play(app); };
      void play(0);
    })();
    return () => { gone = true; scene?.dispose(); };
  }, []);

  const app = APPS[k]!, line = 'after' in app && n > 2 ? app.after : app.say;
  return (
    <div className="hh" ref={root}>
      <ul className="sr-only">{APPS.map((a) => <li key={a.id}>{a.name}: {a.say}</li>)}</ul>
      <canvas className="hh-shell" ref={shell} aria-hidden />
      <div className={`hh-top is-${app.id}`} ref={top} aria-hidden>
        <i className="hh-ico" style={{ '--i': k } as React.CSSProperties} />
        {k === 1 && n === 1 && <><b>YOU</b><span>FOE</span></>}
        {k === 1 && n === 2 && <b className="ok" key="ok">LOCKED</b>}
        {k === 2 && <ol>{MOVES.slice(Math.max(0, Math.min(n, 5) - 3), n).map((m, i) => <li key={Math.max(0, Math.min(n, 5) - 3) + i}>{m}</li>)}</ol>}
        {k === 3 && (n < 9 ? <><b>TRADING FEES</b><i className="hh-bar">{Array.from({ length: 8 }, (_, i) => <i key={i} className={i < n ? 'on' : ''} />)}</i></> : <b className="ok" key="ok">CARD BOUGHT</b>)}
      </div>
      <div className="hh-low" ref={low}>
        <div className="hh-menu" role="group" aria-label="What this site does">
          {APPS.map((a, i) => (
            <button key={a.id} type="button" aria-label={a.name} aria-pressed={i === k} onClick={() => pick.current(i)}>
              <i className="hh-ico" style={{ '--i': i } as React.CSSProperties} />
            </button>
          ))}
        </div>
        <p aria-hidden><b>{app.name}</b><br /><Typed key={line} text={line} /></p>
      </div>
      <canvas className="hh-front" ref={front} aria-hidden />
    </div>
  );
}
