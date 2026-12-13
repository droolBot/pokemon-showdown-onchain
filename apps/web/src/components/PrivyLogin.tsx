'use client';

import { Component, useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { PrivyProvider, getIdentityToken, useLogin, usePrivy, useUser, type PrivyClientConfig, type User } from '@privy-io/react-auth';
import { toSolanaWalletConnectors, useWallets } from '@privy-io/react-auth/solana';
import { useWallet } from '@solana/wallet-adapter-react';
import { createSolanaRpc, createSolanaRpcSubscriptions } from '@solana/kit';
import { apiClient } from '@/lib/api';
import { endpointForCluster } from '@/lib/clientConfig';
import { PrivyWalletName, privyWallet } from '@/lib/privyWallet';
import { PRIVY_LOGOUT_KEY, useNetwork, useSession } from '@/components/Providers';

// module scope: built once (this module only loads in the browser), not on every render
const CONFIG: PrivyClientConfig = {
  loginMethods: ['email', 'google', 'wallet'],
  appearance: { walletChainType: 'solana-only', theme: '#f5f9fa', accentColor: '#14254f', landingHeader: 'Sign in or sign up' },
  externalWallets: { solana: { connectors: toSolanaWalletConnectors({ shouldAutoConnect: false }) } },
  embeddedWallets: { solana: { createOnLogin: 'users-without-wallets' }, ethereum: { createOnLogin: 'off' } },
  // Privy's transaction prompt reads the chain through these (the app's RPC proxy)
  solana: {
    rpcs: {
      'solana:devnet': {
        rpc: createSolanaRpc(endpointForCluster('devnet')),
        rpcSubscriptions: createSolanaRpcSubscriptions('wss://api.devnet.solana.com'),
      },
      'solana:mainnet': {
        rpc: createSolanaRpc(endpointForCluster('mainnet-beta')),
        rpcSubscriptions: createSolanaRpcSubscriptions('wss://api.mainnet-beta.solana.com'),
      },
    },
  },
};

/**
 * Privy, app-wide: sign in with email (one-time code), Google, or a Solana wallet, and sign
 * transactions with the user's Privy wallet. A user with no wallet gets a Privy embedded Solana
 * wallet; the Privy session is swapped for the app's own session for that wallet (/api/auth/privy).
 * The sign-in button renders into the /login page's slot; the wallet bridge hands the Privy
 * wallet to wallet-adapter (lib/privyWallet.ts). Loaded only when NEXT_PUBLIC_PRIVY_APP_ID is set.
 */
export default function PrivyLogin({ appId, slot }: { appId: string; slot: HTMLElement | null }) {
  return (
    <PrivyBoundary slot={slot}>
      <PrivyProvider appId={appId} config={CONFIG}>
        <WalletBridge />
        {slot && createPortal(<PrivyButton />, slot)}
      </PrivyProvider>
    </PrivyBoundary>
  );
}

/** A Privy failure (a wrong app id, its SDK throwing) hides the Privy button, never the wallet sign-in. */
class PrivyBoundary extends Component<{ slot: HTMLElement | null; children: ReactNode }, { failed: boolean }> {
  override state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  override componentDidCatch(error: unknown) {
    console.warn('Privy unavailable:', error);
  }
  override render() {
    if (!this.state.failed) return this.props.children;
    const { slot } = this.props;
    return slot
      ? createPortal(
          <p className="muted" style={{ fontSize: 13, textAlign: 'center', margin: 0 }}>
            Email and Google sign-in is unavailable right now. Use your wallet below.
          </p>,
          slot,
        )
      : null;
  }
}

/**
 * Hands the Privy wallet that holds the session (embedded, or one Privy connected) to the
 * wallet-adapter as the "Privy" wallet, selects it, and ends the Privy session on app sign-out.
 */
function WalletBridge() {
  const { ready, authenticated, logout } = usePrivy();
  const { wallets } = useWallets();
  const { pubkey, signedIn, token } = useSession();
  const { wallet, connected, select } = useWallet();
  const chain = useNetwork()?.cluster === 'devnet' ? 'solana:devnet' : 'solana:mainnet';
  const mine = signedIn ? wallets.find((w) => w.address === pubkey) : undefined;

  useEffect(() => {
    privyWallet.setSigner(
      mine
        ? {
            address: mine.address,
            sign: async (transaction) => (await mine.signTransaction({ transaction, chain })).signedTransaction,
          }
        : null,
    );
  }, [mine, chain]);

  useEffect(() => {
    if (mine && !connected && wallet?.adapter.name !== PrivyWalletName) select(PrivyWalletName);
  }, [mine, connected, wallet, select]);

  // the app signed out (here or before Privy last loaded): end the Privy session too
  useEffect(() => {
    if (!ready || token || !window.localStorage.getItem(PRIVY_LOGOUT_KEY)) return;
    window.localStorage.removeItem(PRIVY_LOGOUT_KEY);
    if (authenticated) void logout();
  }, [ready, authenticated, token, logout]);

  return null;
}

/** Privy answers 429 when sign-ins come fast: wait (as long as it asks) and try again, up to 3 times. */
async function busyRetry<T>(f: () => Promise<T>): Promise<T> {
  for (let i = 0; ; i++) {
    try {
      return await f();
    } catch (e) {
      const { status, retryAfterSeconds } = e as { status?: number; retryAfterSeconds?: number };
      if (status !== 429 || i >= 3) throw e;
      await new Promise((r) => setTimeout(r, Math.min(retryAfterSeconds ?? 2 ** (i + 1), 10) * 1000));
    }
  }
}

/** The user's linked Solana wallets (embedded or external). */
const solanaWallets = (user: User | null) =>
  (user?.linkedAccounts ?? []).flatMap((a) => (a.type === 'wallet' && a.chainType === 'solana' ? [a.address] : []));

function PrivyButton() {
  const { ready, authenticated, user, getAccessToken } = usePrivy();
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

  const wallet = solanaWallets(user)[0] ?? null;
  // Signed in with Privy and a Solana wallet exists (an embedded one appears shortly after a
  // first login): trade the Privy tokens for the app session.
  useEffect(() => {
    if (!want || !authenticated || !wallet || running.current) return;
    running.current = true;
    setBusy(true);
    (async () => {
      await busyRetry(refreshUser); // so the identity token lists the wallet Privy may have just made
      const [accessToken, identityToken] = await busyRetry(() => Promise.all([getAccessToken(), getIdentityToken()]));
      if (!accessToken || !identityToken) {
        throw new Error('Privy gave no identity token. Turn on identity tokens in the Privy dashboard.');
      }
      const r = await apiClient.privyLogin({ accessToken, identityToken, wallet });
      adopt(r.pubkey, r.token); // the login page moves on; the dashboard sends a new sign-up to /welcome
    })()
      .catch((e: unknown) =>
        setError((e as { status?: number }).status === 429 ? 'Privy is busy right now. Wait a minute, then try again.' : e instanceof Error ? e.message : 'Sign-in failed. Try again.'),
      )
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
