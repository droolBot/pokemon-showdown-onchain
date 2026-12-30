'use client';

import { useEffect, useState } from 'react';
import { useWallet } from '@solana/wallet-adapter-react';
import { WalletReadyState } from '@solana/wallet-adapter-base';
import { useSession } from '@/components/Providers';
import { PrivyWalletName } from '@/lib/privyWallet';

/** Suggested when the browser doesn't have them. */
const GET = [
  { name: 'Phantom', url: 'https://phantom.com/download' },
  { name: 'Solflare', url: 'https://solflare.com/download' },
  { name: 'Backpack', url: 'https://backpack.app/downloads' },
];

/**
 * The Solana wallets this browser has (extensions announce themselves through the Wallet Standard).
 * Picking one connects it, then asks it to sign the sign-in message.
 */
export function WalletPicker({ title }: { title: string }) {
  const { wallets: all, wallet, connected } = useWallet();
  const wallets = all.filter((w) => w.adapter.name !== PrivyWalletName); // signs for Privy sign-ins only
  const { login, pending, signingIn, signedIn, error } = useSession();
  const [mounted, setMounted] = useState(false); // the server can't know which wallets a browser has: until then, say nothing
  useEffect(() => setMounted(true), []);

  const detected = wallets.filter((w) => w.readyState === WalletReadyState.Installed);
  const apps = wallets.filter((w) => w.readyState === WalletReadyState.Loadable); // opens the wallet's app / web wallet
  const has = (name: string) => [...detected, ...apps].some((w) => w.adapter.name === name);
  const missing = GET.filter((g) => !has(g.name));
  const busy = !!pending || signingIn || signedIn;

  const status = (name: string, fallback: string) => {
    if (pending === name) return 'Connecting…';
    if (wallet?.adapter.name !== name) return fallback;
    if (signingIn) return 'Approve in your wallet…';
    return signedIn ? 'Signed in' : connected ? 'Connected' : fallback;
  };

  const row = (w: (typeof wallets)[number], fallback: string) => (
    <li key={w.adapter.name}>
      <button type="button" onClick={() => login(w.adapter.name)} disabled={busy}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={w.adapter.icon} alt="" width={32} height={32} />
        <span>{w.adapter.name}</span>
        <small className={pending === w.adapter.name || (signingIn && wallet?.adapter.name === w.adapter.name) ? 'is-busy' : ''}>
          {status(w.adapter.name, fallback)}
        </small>
      </button>
    </li>
  );

  return (
    <section className="wp" aria-labelledby="wp-h">
      <h2 id="wp-h">{title}</h2>
      {!mounted && <span className="skeleton wp-wait" />}
      {mounted && detected.length + apps.length > 0 && <ul>{detected.map((w) => row(w, 'Detected'))}{apps.map((w) => row(w, 'Open app'))}</ul>}
      {mounted && missing.length > 0 && (
        <p className="wp-get">
          {detected.length ? 'Or install ' : 'No Solana wallet found in this browser. Install '}
          {missing.map((g, i) => (
            <span key={g.name}>
              {i > 0 && (i === missing.length - 1 ? ' or ' : ', ')}
              <a href={g.url} target="_blank" rel="noopener noreferrer">{g.name}</a>
            </span>
          ))}.
        </p>
      )}
      {error && <p className="alert danger" role="alert">{error}</p>}
    </section>
  );
}
