'use client';

// The last resort, when the root layout itself throws. It replaces <html>, so none of the app's CSS is there: the styles stay inline.
export default function GlobalError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="en">
      <body style={{ margin: 0, minHeight: '100svh', display: 'grid', placeItems: 'center', background: '#0a0a0a', color: '#f6f6f6', colorScheme: 'dark', fontFamily: 'system-ui, sans-serif' }}>
        <main style={{ maxWidth: 440, padding: 24 }}>
          <h1 style={{ fontSize: 32, lineHeight: 1.1, margin: '0 0 12px' }}>Pokémon Showdown Onchain broke</h1>
          <p style={{ lineHeight: 1.5, margin: '0 0 22px', color: '#a1a1a1' }}>Your cards and anything in escrow are safe: they’re on Solana, not on this page.</p>
          <button type="button" onClick={reset} style={{ padding: '14px 22px', border: 0, borderRadius: 10, background: '#f6f6f6', color: '#0a0a0a', font: '600 16px system-ui, sans-serif', cursor: 'pointer' }}>Load it again</button>
        </main>
      </body>
    </html>
  );
}
