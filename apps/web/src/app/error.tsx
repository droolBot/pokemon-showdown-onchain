'use client';

import { useEffect } from 'react';
import Link from 'next/link';

/** What a page that crashed shows; the navigation stays. */
export default function RouteError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <section className="gate">
      <div>
        <h1>This page broke</h1>
        <p>Your cards and anything in escrow are safe: they’re on Solana, not on this page.</p>
        <div className="row">
          <button type="button" className="btn accent xl" onClick={reset}>Try again</button>
          <Link className="btn xl" href="/">Go home</Link>
        </div>
        {error.digest && <p className="fine gate-ref">If it keeps happening, tell us this code: {error.digest}</p>}
      </div>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img className="is-off" src="/art/match-one-800.avif" alt="" width={800} height={800} />
    </section>
  );
}
