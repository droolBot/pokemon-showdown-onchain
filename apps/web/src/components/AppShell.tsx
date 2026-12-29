'use client';

import { usePathname } from 'next/navigation';

/** Pages already in the new look (loupe.css). Every other page keeps the handheld look (game.css) until it is redone. */
const REDONE = ['/collection'];
export const isRedone = (path: string | null) => REDONE.includes(path ?? '');

/** The frame around every page. Its class decides which of the two looks applies. */
export function AppShell({ children }: { children: React.ReactNode }) {
  return <div className={`app-shell ${isRedone(usePathname()) ? 'loupe' : 'game'}`}>{children}</div>;
}
