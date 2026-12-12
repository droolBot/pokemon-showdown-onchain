'use client';

import { Component, useEffect, useRef, useState, type ReactNode } from 'react';
import { PrivyProvider, getIdentityToken, useLogin, usePrivy, useUser, type User } from '@privy-io/react-auth';
import { toSolanaWalletConnectors } from '@privy-io/react-auth/solana';
import { apiClient } from '@/lib/api';
import { PRIVY_LOGOUT_KEY, useSession } from '@/components/Providers';

/**
 * Sign in with email (one-time code), Google, or a Solana wallet through Privy. A user with no
 * wallet gets a Privy embedded Solana wallet; the Privy session is then swapped for the app's own
 * session for that wallet (/api/auth/privy). Loaded on /login only, and only when the app has a
 * Privy app id (NEXT_PUBLIC_PRIVY_APP_ID).
 */
export default function PrivyLogin({ appId }: { appId: string }) {
  return (
    <PrivyBoundary>
      <PrivyProvider
        appId={appId}
        config={{
          loginMethods: ['email', 'google', 'wallet'],
          appearance: { walletChainType: 'solana-only', theme: '#f8f4ec', accentColor: '#c8351d', landingHeader: 'Sign in or sign up' },
          externalWallets: { solana: { connectors: toSolanaWalletConnectors({ shouldAutoConnect: false }) } },
          embeddedWallets: { solana: { createOnLogin: 'users-without-wallets' }, ethereum: { createOnLogin: 'off' } },
        }}
      >
        <PrivyButton />
      </PrivyProvider>
    </PrivyBoundary>
  );
}

/** A Privy failure (a wrong app id, its SDK throwing) hides this button, never the wallet sign-in below it. */
class PrivyBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  override state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  override componentDidCatch(error: unknown) {
    console.warn('Privy sign-in unavailable:', error);
  }
  override render() {
    if (!this.state.failed) return this.props.children;
    return (
      <p className="muted" style={{ fontSize: 13, textAlign: 'center', margin: 0 }}>
        Email and Google sign-in is unavailable right now. Use your wallet below.
      </p>
    );
  }
}

/** The user's linked Solana wallets (embedded or external). */
const solanaWallets = (user: User | null) =>
  (user?.linkedAccounts ?? []).flatMap((a) => (a.type === 'wallet' && a.chainType === 'solana' ? [a.address] : []));

function PrivyButton() {
  const { ready, authenticated, user, getAccessToken, logout } = usePrivy();
  const { refreshUser } = useUser();
  const { adopt } = useSession();
  const [want, setWant] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const running = useRef(false);
  const { login } = useLogin({
    onComplete: () => setWant(true),
    onError: (e) => {
      if (e !== 'exited_auth_flow') setError('Sign-in did not finish. Try again.');
    },
  });

  // the app signed out since Privy last ran here: end the Privy session too
  useEffect(() => {
    if (!ready || !window.localStorage.getItem(PRIVY_LOGOUT_KEY)) return;
    window.localStorage.removeItem(PRIVY_LOGOUT_KEY);
    if (authenticated) void logout();
  }, [ready, authenticated, logout]);

  const wallet = solanaWallets(user)[0] ?? null;
  // Signed in with Privy and a Solana wallet exists (an embedded one appears shortly after a
  // first login): trade the Privy tokens for the app session.
  useEffect(() => {
    if (!want || !authenticated || !wallet || running.current) return;
    running.current = true;
    setBusy(true);
    (async () => {
      await refreshUser(); // so the identity token lists the wallet Privy may have just made
      const [accessToken, identityToken] = await Promise.all([getAccessToken(), getIdentityToken()]);
      if (!accessToken || !identityToken) {
        throw new Error('Privy gave no identity token. Turn on identity tokens in the Privy dashboard.');
      }
      const r = await apiClient.privyLogin({ accessToken, identityToken, wallet });
      adopt(r.pubkey, r.token); // the login page moves on; the dashboard sends a new sign-up to /welcome
    })()
      .catch((e: unknown) => setError(e instanceof Error ? e.message : 'Sign-in failed. Try again.'))
      .finally(() => {
        running.current = false;
        setBusy(false);
        setWant(false);
      });
  }, [want, authenticated, wallet, refreshUser, getAccessToken, adopt]);

  const start = () => {
    setError(null);
    if (authenticated) setWant(true);
    else login();
  };

  return (
    <>
      <button type="button" className="btn accent block" disabled={!ready || busy} onClick={start}>
        {busy ? 'Signing you in…' : 'Continue with email, Google or a wallet'}
      </button>
      {want && authenticated && !wallet && !busy && (
        <p className="muted" style={{ fontSize: 12, textAlign: 'center', margin: '8px 0 0' }}>Setting up your Solana wallet…</p>
      )}
      {error && <div className="alert danger" style={{ marginTop: 10 }}>{error}</div>}
    </>
  );
}
