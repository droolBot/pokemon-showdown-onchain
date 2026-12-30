'use client';

import { useEffect, useRef, useState } from 'react';

/** A number that runs to its new value when it changes, and is simply there the first time. */
export function Num({ value, digits = 2, min }: { value: number; digits?: number; min?: number }) {
  const [shown, setShown] = useState(value);
  const at = useRef(value);
  useEffect(() => {
    const from = at.current;
    if (from === value) return;
    const t0 = performance.now();
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let raf = requestAnimationFrame(function step(now) {
      const p = still ? 1 : Math.min(1, Math.max(0, now - t0) / 380);
      at.current = p === 1 ? value : from + (value - from) * (1 - (1 - p) ** 3);
      setShown(at.current);
      if (p < 1) raf = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(raf);
  }, [value]);
  return <>{shown.toLocaleString('en-US', { maximumFractionDigits: digits, minimumFractionDigits: min })}</>;
}
