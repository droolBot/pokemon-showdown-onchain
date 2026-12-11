'use client';

import { useEffect, useState, type ReactNode } from 'react';

/** Renders its children only in the browser, after hydration (for widgets whose markup depends on the device). */
export function AfterMount({ children }: { children: ReactNode }) {
  const [on, setOn] = useState(false);
  useEffect(() => setOn(true), []);
  return on ? <>{children}</> : null;
}
