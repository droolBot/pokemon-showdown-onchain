import { useEffect } from 'react';

/** While `on`, asks before this page is left: through a link, with Back, or by closing or reloading the tab. */
export function useLeaveQuestion(on: boolean, question: string) {
  useEffect(() => {
    if (!on) return;
    const off = new AbortController(), { signal } = off;
    addEventListener('beforeunload', (e) => e.preventDefault(), { signal }); // the browser asks this one in its own words
    addEventListener('click', (e) => {
      const link = (e.target as Element).closest('a[href]');
      if (!link || link.getAttribute('target') || e.ctrlKey || e.metaKey || e.shiftKey) return; // opens beside the battle
      if (!confirm(question)) { e.preventDefault(); e.stopPropagation(); }
    }, { signal, capture: true });
    // Back only takes away an entry added for it (still there after a reload), and that brings up the question
    const guard = () => { if (!history.state?.guard) history.pushState({ guard: true }, ''); };
    guard();
    addEventListener('popstate', () => {
      if (!confirm(question)) return guard();
      off.abort(); // answered: going back must not ask again
      history.back();
    }, { signal });
    return () => { off.abort(); if (history.state?.guard) history.back(); };
  }, [on, question]);
}
