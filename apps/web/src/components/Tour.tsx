'use client';

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import './tour.css';

/** One stop on the tour. `sel` may list alternatives ("desktop, phone"): the first visible one is lit. No `sel` = centred card. */
export type TourStep = { sel?: string; title: string; text: string };

type Box = { top: number; left: number; width: number; height: number };
const PAD = 8; // breathing room around the lit element
const GAP = 14; // between the lit element and the card

function find(sel?: string): Element | null {
  if (!sel) return null;
  for (const el of document.querySelectorAll(sel)) {
    const r = el.getBoundingClientRect();
    if (r.width > 0 && r.height > 0) return el;
  }
  return null;
}

/**
 * A first-visit walkthrough: darkens the page and lights one element at a time with a line or two
 * about it. The spotlight is one fixed box whose huge box-shadow is the dark; a transparent layer
 * over everything keeps the page from being clicked mid-tour.
 */
export function Tour({ steps, open, onClose }: { steps: TourStep[]; open: boolean; onClose: () => void }) {
  const [i, setI] = useState(0);
  const [box, setBox] = useState<Box | null>(null);
  const [card, setCard] = useState<{ top: number; left: number } | null>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const nextRef = useRef<HTMLButtonElement>(null);
  const step = steps[i];
  const last = i === steps.length - 1;

  useEffect(() => { if (open) setI(0); }, [open]);

  // Bring the step's element into view once, then follow it every frame (scrolling, resizing, late layout).
  useEffect(() => {
    if (!open) return;
    const smooth = window.matchMedia('(prefers-reduced-motion: no-preference) and (min-width: 961px)').matches;
    find(step?.sel)?.scrollIntoView({ block: 'center', behavior: smooth ? 'smooth' : 'auto' });
    nextRef.current?.focus({ preventScroll: true });
    let raf = 0;
    const tick = () => {
      const el = find(step?.sel);
      const r = el?.getBoundingClientRect();
      const b = r ? { top: r.top - PAD, left: r.left - PAD, width: r.width + PAD * 2, height: r.height + PAD * 2 } : null;
      setBox((p) => (p && b && p.top === b.top && p.left === b.left && p.width === b.width && p.height === b.height) || (!p && !b) ? p : b);
      raf = requestAnimationFrame(tick);
    };
    tick();
    return () => cancelAnimationFrame(raf);
  }, [open, step?.sel]);

  // Card below the element if it fits, else above, else centred; always inside the screen.
  useLayoutEffect(() => {
    const c = cardRef.current;
    if (!open || !c) return;
    const vw = window.innerWidth, vh = window.innerHeight, h = c.offsetHeight, w = c.offsetWidth;
    let top = (vh - h) / 2, left = (vw - w) / 2;
    if (box) {
      if (box.top + box.height + GAP + h < vh - 8) top = box.top + box.height + GAP;
      else if (box.top - GAP - h > 8) top = box.top - GAP - h;
      left = Math.min(Math.max(box.left + box.width / 2 - w / 2, 12), vw - w - 12);
    }
    setCard((p) => (p && p.top === top && p.left === left ? p : { top, left }));
  }, [open, box, i]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      else if (e.key === 'ArrowRight') setI((n) => Math.min(n + 1, steps.length - 1));
      else if (e.key === 'ArrowLeft') setI((n) => Math.max(n - 1, 0));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose, steps.length]);

  if (!open || !step || typeof document === 'undefined') return null;
  const hole = box ?? { top: window.innerHeight / 2, left: window.innerWidth / 2, width: 0, height: 0 };

  return createPortal(
    <div className="tour" role="dialog" aria-modal="true" aria-labelledby="tour-title" aria-describedby="tour-text">
      <div className="tour-block" />
      <div className={`tour-hole${box ? '' : ' is-none'}`} style={hole} aria-hidden />
      <div ref={cardRef} className="tour-card" style={card ?? { visibility: 'hidden' }}>
        <p className="tour-count">{i + 1} of {steps.length}</p>
        <h2 id="tour-title">{step.title}</h2>
        <p id="tour-text">{step.text}</p>
        <div className="tour-actions">
          {!last && <button type="button" className="tour-skip" onClick={onClose}>Skip tour</button>}
          {i > 0 && <button type="button" className="btn secondary sm" onClick={() => setI(i - 1)}>Back</button>}
          <button ref={nextRef} type="button" className="btn accent sm" onClick={() => (last ? onClose() : setI(i + 1))}>
            {last ? 'Start playing' : 'Next'}
          </button>
        </div>
        <div className="tour-dots" aria-hidden>{steps.map((_, n) => <span key={n} className={n === i ? 'is-on' : undefined} />)}</div>
      </div>
    </div>,
    document.body,
  );
}
