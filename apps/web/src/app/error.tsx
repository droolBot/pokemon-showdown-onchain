'use client';

import { useEffect } from 'react';
import Link from 'next/link';

// Route-level crash screen (nav stays up). Without it a client exception
// blanked the page with Next's bare "Application error" text.
export default function RouteError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div className="ow ow-launch pad">
      <div className="ow-wrap pad-missing">
        <p className="ow-sec-kicker">Error</p>
        <h1 className="ow-h2">This page hit a snag</h1>
        <p>Nothing was lost — your cards and any escrowed stakes live on-chain. Try again, or head home.</p>
        <p>
          <button type="button" className="ow-btn ow-btn-red" onClick={reset}>Try again</button>{' '}
          <Link className="ow-btn ow-btn-ghost" href="/">Home</Link>
        </p>
        {error.digest ? <p style={{ fontSize: 12, opacity: 0.6 }}>Ref: {error.digest}</p> : null}
      </div>
    </div>
  );
}
