'use client';

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import './tour.css';

/**
 * One stop on the tour. `sel` may list alternatives ("desktop, phone"): the first visible one is lit.
 * No `sel` = nothing lit, text centred. `video` = one of the clips in /media/tour (rendered by
 * scripts/video/render.mjs --tour): the task being done, silent, looping.
 */
export type TourStep = { sel?: string; title: string; text: string; video?: 'faucet' | 'team' | 'buy' | 'battle' };
const V = 2; // bump after re-rendering the clips: /media is cached as immutable

type Box = { x: number; y: number; w: number; h: number };
const PAD = 10; // breathing room around the lit element
const GAP = 18; // between the lit element and the words

/** The part of the screen not under the sticky nav or the phone's bottom bar. */
function safeArea() {
  const nav = document.querySelector('.nav')?.getBoundingClientRect();
  const bar = document.querySelector('.bottom-nav')?.getBoundingClientRect();
  return { top: Math.max(nav && nav.height ? nav.bottom : 0, 0) + 12, bottom: (bar && bar.height ? bar.top : window.innerHeight) - 12 };
}

function find(sel?: string): Element | null {
  if (!sel) return null;
  for (const el of document.querySelectorAll(sel)) {
    const r = el.getBoundingClientRect();
    if (r.width > 0 && r.height > 0) return el;
  }
  return null;
}

/**
 * A first-visit walkthrough. The page dims and one element at a time stays lit, with a line or two
 * beside it. A click or tap anywhere moves on; Esc ends it. The dim is an SVG mask whose hole is
 * blurred, so the light has a soft edge instead of an outline.
 */
export function Tour({ steps, open, onClose }: { steps: TourStep[]; open: boolean; onClose: () => void }) {
  const [i, setI] = useState(0);
  const [box, setBox] = useState<Box | null>(null);
  const [pos, setPos] = useState<{ top: number; left: number; cut?: number } | null>(null);
  const textRef = useRef<HTMLDivElement>(null);
  const step = steps[i];
  const last = i === steps.length - 1;
  const next = () => (last ? onClose() : setI(i + 1));

  useEffect(() => { if (open) setI(0); }, [open]);

  // Fetch every clip and its still as soon as the tour opens, so a video step never shows an empty box.
  useEffect(() => {
    if (!open) return;
    const av1 = document.createElement('video').canPlayType('video/mp4; codecs="av01.0.05M.08"') !== '';
    for (const { video } of steps) {
      if (!video) continue;
      new Image().src = `/media/tour/${video}.webp?v=${V}`;
      void fetch(`/media/tour/${video}${av1 ? '.av1' : ''}.mp4?v=${V}`).catch(() => {});
    }
  }, [open, steps]);

  // Follow the lit element every frame (scrolling, resizing, late layout).
  useEffect(() => {
    if (!open) return;
    let raf = 0;
    const tick = () => {
      const r = find(step?.sel)?.getBoundingClientRect();
      const b = r ? { x: r.left - PAD, y: r.top - PAD, w: r.width + PAD * 2, h: r.height + PAD * 2 } : null;
      setBox((p) => ((p && b && p.x === b.x && p.y === b.y && p.w === b.w && p.h === b.h) || (!p && !b) ? p : b));
      raf = requestAnimationFrame(tick);
    };
    tick();
    return () => cancelAnimationFrame(raf);
  }, [open, step?.sel]);

  // Once per step: scroll so the element and its words fit between the top nav and the phone's bottom bar.
  const scrolled = useRef(-1);
  useLayoutEffect(() => {
    const t = textRef.current, el = find(step?.sel);
    if (!open || !t || scrolled.current === i) return;
    scrolled.current = i;
    if (!el) return;
    const { top: lo, bottom: hi } = safeArea();
    const r = el.getBoundingClientRect(), eh = r.height + PAD * 2, need = eh + GAP + t.offsetHeight, room = hi - lo;
    const at = need <= room ? lo + (room - need) / 2 : lo; // too tall for both: its top under the nav, words over the rest
    window.scrollTo({ top: window.scrollY + r.top - PAD - at, behavior: 'auto' });
  }, [open, i, step?.sel]);
  useEffect(() => { if (!open) scrolled.current = -1; }, [open]);

  // Words below the element if they fit, else above, else beside it, else at the bottom; always on screen.
  useLayoutEffect(() => {
    const t = textRef.current;
    if (!open || !t) return;
    const vw = window.innerWidth, vh = window.innerHeight, h = t.offsetHeight, w = t.offsetWidth;
    const { top: lo, bottom: hi } = safeArea();
    const clampX = (x: number) => Math.min(Math.max(x, 16), vw - w - 16);
    const clampY = (y: number) => Math.min(Math.max(y, lo), hi - h);
    let top = (vh - h) / 2, left = (vw - w) / 2, cut: number | undefined;
    if (box) {
      if (box.y + box.h + GAP + h <= hi) { top = box.y + box.h + GAP; left = clampX(box.x); }
      else if (box.y - GAP - h >= lo) { top = box.y - GAP - h; left = clampX(box.x); }
      else if (box.x + box.w + GAP + w <= vw - 16) { left = box.x + box.w + GAP; top = clampY(box.y); }
      else if (box.x - GAP - w >= 16) { left = box.x - GAP - w; top = clampY(box.y); }
      else { left = clampX(box.x); top = hi - h; cut = top - GAP; }
    }
    setPos((p) => (p && p.top === top && p.left === left && p.cut === cut ? p : { top, left, cut }));
  }, [open, box, i]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      else if (e.key === 'ArrowRight' || e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setI((n) => (n + 1 < steps.length ? n + 1 : (onClose(), n))); }
      else if (e.key === 'ArrowLeft') setI((n) => Math.max(n - 1, 0));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose, steps.length]);

  if (!open || !step || typeof document === 'undefined') return null;

  return createPortal(
    <div className="tour" role="dialog" aria-modal="true" aria-labelledby="tour-title" aria-describedby="tour-text" onClick={next}>
      <svg className="tour-dim" aria-hidden>
        <defs>
          <filter id="tour-soft" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="14" /></filter>
          <mask id="tour-mask">
            <rect width="100%" height="100%" fill="#fff" />
            {box && <rect x={box.x} y={box.y} width={box.w} height={Math.max(Math.min(box.h, (pos?.cut ?? Infinity) - box.y), 0)} rx="18" fill="#000" filter="url(#tour-soft)" />}
          </mask>
        </defs>
        <rect width="100%" height="100%" mask="url(#tour-mask)" />
      </svg>
      <div key={i} ref={textRef} className={`tour-words${step.video ? ' has-video' : ''}`} style={pos ? { top: pos.top, left: pos.left } : { visibility: 'hidden' }}>
        {step.video && (
          <video className="tour-video" autoPlay muted loop playsInline poster={`/media/tour/${step.video}.webp?v=${V}`} aria-hidden>
            <source src={`/media/tour/${step.video}.av1.mp4?v=${V}`} type='video/mp4; codecs="av01.0.05M.08"' />
            <source src={`/media/tour/${step.video}.mp4?v=${V}`} type="video/mp4" />
          </video>
        )}
        <h2 id="tour-title">{step.title}</h2>
        <p id="tour-text">{step.text}</p>
        <p className="tour-hint">{last ? 'Tap anywhere to start' : 'Tap anywhere to continue'}</p>
      </div>
    </div>,
    document.body,
  );
}
