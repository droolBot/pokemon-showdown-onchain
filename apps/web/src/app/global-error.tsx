'use client';

// Last-resort screen when the root layout itself throws. It replaces <html>, so
// none of the app CSS is loaded — keep the styles inline.
export default function GlobalError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="en">
      <body style={{ margin: 0, minHeight: '100vh', display: 'grid', placeItems: 'center', background: '#e9e3d1', color: '#1c1a17', fontFamily: 'system-ui, sans-serif' }}>
        <main style={{ maxWidth: 440, padding: 24, textAlign: 'center' }}>
          <h1 style={{ fontSize: 28, margin: '0 0 8px' }}>Pokémon Showdown Onchain hit a snag</h1>
          <p style={{ lineHeight: 1.5 }}>Nothing was lost — your cards and any escrowed stakes live on-chain.</p>
          <button
            type="button"
            onClick={reset}
            style={{ marginTop: 12, padding: '10px 18px', border: '3px solid #1c1a17', background: '#e3120b', color: '#fff', fontWeight: 700, cursor: 'pointer' }}
          >
            Reload
          </button>
        </main>
      </body>
    </html>
  );
}
