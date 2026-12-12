'use client';

import { useEffect, useRef } from 'react';
import { useWallet } from '@solana/wallet-adapter-react';
import { WalletReadyState } from '@solana/wallet-adapter-base';
import { useSession } from '@/components/Providers';
import { PrivyWalletName } from '@/lib/privyWallet';
import './wallet-picker.css';

/** Suggested when the browser doesn't have them. */
const GET = [
  { name: 'Phantom', url: 'https://phantom.com/download' },
  { name: 'Solflare', url: 'https://solflare.com/download' },
  { name: 'Backpack', url: 'https://backpack.app/downloads' },
];

/**
 * "Detected wallets": the Solana wallets this browser has (extensions announce themselves through
 * the Wallet Standard). Picking one connects it, then asks it to sign the sign-in message.
 */
export function WalletPicker({ onClose }: { onClose: () => void }) {
  const { wallets: all, wallet, connected } = useWallet();
  const wallets = all.filter((w) => w.adapter.name !== PrivyWalletName); // signs for Privy sign-ins only
  const { login, pending, signingIn, error } = useSession();
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    const onDown = (e: PointerEvent) => {
      const t = e.target as Element;
      if (!ref.current?.contains(t) && !t.closest?.('[data-wp-trigger]')) onClose();
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('pointerdown', onDown);
    ref.current?.querySelector<HTMLElement>('button, a')?.focus();
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('pointerdown', onDown);
    };
  }, [onClose]);

  const detected = wallets.filter((w) => w.readyState === WalletReadyState.Installed);
  const apps = wallets.filter((w) => w.readyState === WalletReadyState.Loadable); // opens the wallet's app / web wallet
  const has = (name: string) => [...detected, ...apps].some((w) => w.adapter.name === name);
  const missing = GET.filter((g) => !has(g.name));
  const busy = !!pending || signingIn;

  const status = (name: string, fallback: string) => {
    if (pending === name) return 'Connecting…';
    if (wallet?.adapter.name !== name) return fallback;
    if (signingIn) return 'Approve in your wallet…';
    return connected ? 'Connected' : fallback;
  };

  const row = (w: (typeof wallets)[number], fallback: string) => (
    <li key={w.adapter.name}>
      <button type="button" onClick={() => login(w.adapter.name)} disabled={busy}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={w.adapter.icon} alt="" width={28} height={28} />
        <span>{w.adapter.name}</span>
        <small className={pending === w.adapter.name || (signingIn && wallet?.adapter.name === w.adapter.name) ? 'is-busy' : ''}>
          {status(w.adapter.name, fallback)}
        </small>
      </button>
    </li>
  );

  return (
    <div className="wp" ref={ref} role="dialog" aria-labelledby="wp-h">
      <p className="wp-h" id="wp-h">Detected wallets</p>
      {detected.length > 0 ? (
        <ul>{detected.map((w) => row(w, 'Detected'))}</ul>
      ) : (
        <p className="wp-none">No Solana wallet extension found in this browser.</p>
      )}
      {apps.length > 0 && (
        <>
          <p className="wp-sub">{detected.length ? 'Also available' : 'Use a wallet app'}</p>
          <ul>{apps.map((w) => row(w, 'Open'))}</ul>
        </>
      )}
      {missing.length > 0 && (
        <p className="wp-get">
          {detected.length ? 'Install another: ' : 'Install one: '}
          {missing.map((g, i) => (
            <span key={g.name}>
              {i > 0 && ', '}
              <a href={g.url} target="_blank" rel="noopener noreferrer">{g.name}</a>
            </span>
          ))}
        </p>
      )}
      {error && <p className="wp-err" role="alert">{error}</p>}
    </div>
  );
}
