'use client';

import { useEffect, useRef, type ReactNode, type RefObject } from 'react';
import { createPortal } from 'react-dom';

/** While `on`: nothing behind `box` can be reached, Escape or Android's Back calls `onClose`, and the focus then goes back where it was. */
export function useModal(box: RefObject<HTMLElement | null>, onClose: () => void, on = true) {
  const close = useRef(onClose);
  useEffect(() => { close.current = onClose; });

  useEffect(() => {
    if (!on) return;
    const from = document.activeElement as HTMLElement | null;
    const behind = [...document.body.children].filter((n) => n !== box.current && !n.hasAttribute('inert'));
    behind.forEach((n) => n.setAttribute('inert', ''));
    (box.current!.querySelector<HTMLElement>('.overlay-x') ?? box.current!).focus({ preventScroll: true });
    // hears Escape and Android's Back alike; Safari and Firefox only have the key
    const CloseWatcher = (window as { CloseWatcher?: new () => { onclose: (() => void) | null; destroy(): void } }).CloseWatcher;
    const watch = CloseWatcher && new CloseWatcher();
    if (watch) watch.onclose = () => close.current();
    const key = (e: KeyboardEvent) => { if (!watch && e.key === 'Escape') close.current(); };
    window.addEventListener('keydown', key);
    return () => {
      watch?.destroy();
      window.removeEventListener('keydown', key);
      behind.forEach((n) => n.removeAttribute('inert'));
      from?.focus({ preventScroll: true });
    };
  }, [box, on]);
}

/**
 * A window over the page, at the end of <body> so nothing on the page can trap or cover it. A click beside it closes it too.
 * Not a native modal dialog: that would cover the site's own cursor.
 */
export function Overlay({ className = '', label, onClose, children }: { className?: string; label: string; onClose: () => void; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  useModal(box, onClose);

  return createPortal(
    <div ref={box} className={`overlay ${className}`} role="dialog" aria-modal="true" aria-label={label} tabIndex={-1} onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>{children}</div>,
    document.body,
  );
}
