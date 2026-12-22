'use client';

import { usePathname, useRouter } from 'next/navigation';
import {
  Suspense,
  createContext,
  lazy,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import { ConnectionProvider, WalletProvider, useWallet } from '@solana/wallet-adapter-react';
import { WalletModalProvider } from '@solana/wallet-adapter-react-ui';
import type { WalletError, WalletName } from '@solana/wallet-adapter-base';
import { PhantomWalletAdapter } from '@solana/wallet-adapter-phantom';
import { SolflareWalletAdapter } from '@solana/wallet-adapter-solflare';
import bs58 from 'bs58';
import { clientConfig, endpointForCluster } from '@/lib/clientConfig';
import { activeWallet, apiClient, clearToken, getToken, setActiveWallet, setToken, type DasNetwork } from '@/lib/api';
import { warmSessionCaches } from '@/lib/clientCache';
import { DAS_SETTINGS_CHANGED, readNetworkChangeDetail } from '@/lib/networkEvents';
import { privyWallet } from '@/lib/privyWallet';
import '@solana/wallet-adapter-react-ui/styles.css';

/* ---------------- network (data source / cluster) ---------------- */

export interface NetworkInfo {
  mode: DasNetwork;
  cluster: 'mainnet-beta' | 'devnet';
  onChain: boolean;
}

const NetworkContext = createContext<NetworkInfo | null>(null);
export const useNetwork = () => useContext(NetworkContext);

/* ---------------- session (SIWS) ---------------- */

interface SessionCtx {
  /** The connected wallet, else the wallet whose session is active. */
  pubkey: string | null;
  token: string | null;
  signedIn: boolean;
  signingIn: boolean;
  signIn: () => Promise<void>;
  /** Connect the wallet the user picked, then sign in with it (skipped if it already has a session). */
  login: (wallet: WalletName) => void;
  /** The wallet being connected from the picker. */
  pending: string | null;
  signOut: () => void;
  /** Take a session issued some other way (Privy sign-in) and act as its wallet. */
  adopt: (pubkey: string, token: string) => void;
  error: string | null;
}

/** Set on sign-out; Privy logs out too when it sees it. */
export const PRIVY_LOGOUT_KEY = 'battler_privy_logout';
/** The wallet whose session came from Privy: Privy loads on every page for it, to sign. */
const PRIVY_SESSION_KEY = 'battler_privy_session';

// Privy (email, Google, embedded wallets) only when the app has a Privy app id.
const PRIVY_APP_ID = process.env.NEXT_PUBLIC_PRIVY_APP_ID ?? '';
// a chunk that fails to load must not take the app down: wallet sign-in stays
const PrivyLogin = lazy(() =>
  import('@/components/PrivyLogin').catch((e: unknown) => {
    console.warn('Privy unavailable:', e);
    return { default: () => <></> };
  }),
);

/** /login hands its Privy button slot here; Privy renders the button into it. */
export const PrivySlot = createContext<(el: HTMLElement | null) => void>(() => {});

const SessionContext = createContext<SessionCtx>({
  pubkey: null,
  token: null,
  signedIn: false,
  signingIn: false,
  signIn: async () => {},
  login: () => {},
  pending: null,
  signOut: () => {},
  adopt: () => {},
  error: null,
});

export const useSession = () => useContext(SessionContext);

/** Wallet errors in words a player can act on. */
function walletMessage(e: unknown): string {
  const m = e instanceof Error ? e.message || e.name : String(e);
  if (/reject|denied|cancel|closed/i.test(m)) return 'You closed the request in your wallet. Pick the wallet again to retry.';
  if (/locked|unlock/i.test(m)) return 'Unlock your wallet, then pick it again.';
  return m || 'The wallet did not respond. Pick it again to retry.';
}

function SessionProvider({ children }: { children: ReactNode }) {
  const { publicKey, signMessage, disconnect, select, connect, wallet, connected } = useWallet();
  const router = useRouter();
  const pathname = usePathname();
  const [leaving, setLeaving] = useState(false);
  // Null on the server and the first client render (localStorage is browser-only).
  const [token, setTok] = useState<string | null>(null);
  const [active, setActive] = useState<string | null>(null);
  const [signingIn, setSigningIn] = useState(false);
  const [pending, setPending] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [privySlot, setPrivySlot] = useState<HTMLElement | null>(null);
  const [privyOn, setPrivyOn] = useState(false);
  const connectedPk = publicKey?.toBase58() ?? null;

  // On load, resume the last wallet's session; when a wallet connects (or the user switches
  // accounts inside it), act as that wallet, with its own session or none.
  useEffect(() => {
    if (connectedPk) setActiveWallet(connectedPk);
    setActive(activeWallet());
    setTok(getToken());
  }, [connectedPk]);

  useEffect(() => {
    if (!token) return;
    void import('@/lib/clientCache').then(({ warmSessionCaches }) => warmSessionCaches());
  }, [token]);

  // A token the API rejected (cleared by the api client on a 401) drops us to signed out.
  useEffect(() => {
    const onExpired = () => setTok(null);
    const onWalletError = (e: Event) => {
      setError(walletMessage((e as CustomEvent<WalletError>).detail));
      setPending(null);
    };
    window.addEventListener('session-expired', onExpired);
    window.addEventListener('wallet-error', onWalletError);
    return () => {
      window.removeEventListener('session-expired', onExpired);
      window.removeEventListener('wallet-error', onWalletError);
    };
  }, []);

  const signIn = useCallback(async () => {
    setError(null);
    if (!publicKey) return setError('Pick a wallet first.');
    if (!signMessage) return setError('This wallet can’t sign messages. Pick another one.');
    setSigningIn(true);
    try {
      const pk = publicKey.toBase58();
      const { message } = await apiClient.nonce(pk);
      const sig = await signMessage(new TextEncoder().encode(message));
      const { token: jwt } = await apiClient.verify({ pubkey: pk, message, signature: bs58.encode(sig) });
      setToken(pk, jwt);
      setActive(pk);
      setTok(jwt);
      void warmSessionCaches();
    } catch (e) {
      setError(walletMessage(e));
    } finally {
      setSigningIn(false);
    }
  }, [publicKey, signMessage]);

  const login = useCallback(
    (name: WalletName) => {
      setError(null);
      setPending(name);
      if (wallet?.adapter.name !== name) select(name); // autoConnect connects it
      else if (!connected) connect().catch(() => {}); // the failure arrives as a 'wallet-error'
    },
    [wallet, connected, select, connect],
  );

  // Once the picked wallet is connected: sign in, unless it already has a session.
  useEffect(() => {
    if (!pending || !connected || !connectedPk || wallet?.adapter.name !== pending) return;
    setPending(null);
    if (!getToken()) void signIn();
  }, [pending, connected, connectedPk, wallet, signIn]);

  const signOut = useCallback(() => {
    void import('@/lib/clientCache').then(({ clientCache }) => clientCache.clearAll());
    clearToken();
    // a Privy session lives in Privy's own storage: Privy ends it when it sees this
    window.localStorage.setItem(PRIVY_LOGOUT_KEY, '1');
    window.localStorage.removeItem(PRIVY_SESSION_KEY);
    setLeaving(true);
    router.push('/');
  }, [router]);

  // Signing out goes to the landing first and drops the session there, so the page you leave never
  // turns into its "Sign in" gate. The landing is fetched ahead of time; if the app's own navigation
  // still gets stuck, load it the ordinary way.
  useEffect(() => { if (token) router.prefetch('/'); }, [token, router]);
  useEffect(() => {
    if (!leaving) return;
    if (pathname !== '/') {
      const stuck = window.setTimeout(() => { void disconnect(); window.location.assign('/'); }, 1500);
      return () => window.clearTimeout(stuck);
    }
    setLeaving(false);
    setTok(null);
    void disconnect();
  }, [leaving, pathname, disconnect]);

  const adopt = useCallback(
    (pk: string, jwt: string) => {
      setToken(pk, jwt);
      window.localStorage.setItem(PRIVY_SESSION_KEY, pk);
      setActive(pk);
      setTok(jwt);
      setError(null);
      // a different wallet left connected would otherwise be shown as the one signed in
      if (connectedPk && connectedPk !== pk) void disconnect();
      void warmSessionCaches();
    },
    [connectedPk, disconnect],
  );

  // Load Privy on /login, and on every page for a Privy session (its wallet signs through Privy).
  // Wallet-only users never load it anywhere else.
  useEffect(() => {
    if (PRIVY_APP_ID && (privySlot || (token && active && window.localStorage.getItem(PRIVY_SESSION_KEY) === active))) setPrivyOn(true);
  }, [privySlot, token, active]);

  const pubkey = connectedPk ?? (token ? active : null);
  const value = useMemo<SessionCtx>(
    () => ({ pubkey, token, signedIn: !!token, signingIn, signIn, login, pending, signOut, adopt, error }),
    [pubkey, token, signingIn, signIn, login, pending, signOut, adopt, error],
  );

  return (
    <SessionContext.Provider value={value}>
      <PrivySlot.Provider value={setPrivySlot}>{children}</PrivySlot.Provider>
      {privyOn && (
        <Suspense fallback={privySlot && createPortal(<button type="button" className="btn accent block" disabled>Continue with email, Google or a wallet</button>, privySlot)}>
          <PrivyLogin appId={PRIVY_APP_ID} slot={privySlot} />
        </Suspense>
      )}
    </SessionContext.Provider>
  );
}

const NETWORK_CACHE_KEY = 'battler_network';

function defaultNetwork(): NetworkInfo {
  const cluster = clientConfig.cluster === 'devnet' ? 'devnet' : 'mainnet-beta';
  return { mode: cluster === 'devnet' ? 'devnet' : 'mainnet', cluster, onChain: true };
}

function readCachedNetwork(): NetworkInfo | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = sessionStorage.getItem(NETWORK_CACHE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as NetworkInfo;
  } catch {
    return null;
  }
}

function persistNetworkCache(n: NetworkInfo): void {
  try {
    sessionStorage.setItem(NETWORK_CACHE_KEY, JSON.stringify(n));
  } catch {
    /* quota */
  }
}

export function Providers({ children }: { children: ReactNode }) {
  const wallets = useMemo(
    () => [new PhantomWalletAdapter(), new SolflareWalletAdapter(), ...(PRIVY_APP_ID ? [privyWallet] : [])],
    [],
  );
  // Same value on the server and the first client render (the sessionStorage
  // cache is browser-only — reading it here caused a hydration mismatch on every
  // page: server "MAINNET" vs client "DEVNET"). The cache is applied post-mount.
  const [network, setNetwork] = useState<NetworkInfo | null>(defaultNetwork);

  useEffect(() => {
    let alive = true;
    const cached = readCachedNetwork();
    if (cached) setNetwork(cached);
    const load = () => {
      apiClient
        .network()
        .then((n) => {
          if (!alive) return;
          setNetwork(n);
          persistNetworkCache(n);
        })
        .catch(() => {
          if (alive) setNetwork((prev) => prev ?? defaultNetwork());
        });
    };
    const onSettingsChanged = (ev: Event) => {
      const detail = readNetworkChangeDetail(ev);
      if (detail) {
        const optimistic: NetworkInfo = { mode: detail.mode, cluster: detail.cluster, onChain: true };
        setNetwork(optimistic);
        persistNetworkCache(optimistic);
      }
      load();
    };
    load();
    window.addEventListener(DAS_SETTINGS_CHANGED, onSettingsChanged);
    return () => {
      alive = false;
      window.removeEventListener(DAS_SETTINGS_CHANGED, onSettingsChanged);
    };
  }, []);

  const cluster = network?.cluster ?? (clientConfig.cluster === 'devnet' ? 'devnet' : 'mainnet-beta');
  const endpoint = useMemo(() => endpointForCluster(cluster), [cluster]);

  return (
    <NetworkContext.Provider value={network}>
      <ConnectionProvider endpoint={endpoint}>
        <WalletProvider
          wallets={wallets}
          autoConnect
          onError={(e) => window.dispatchEvent(new CustomEvent('wallet-error', { detail: e }))}
        >
          <WalletModalProvider>
            <SessionProvider>{children}</SessionProvider>
          </WalletModalProvider>
        </WalletProvider>
      </ConnectionProvider>
    </NetworkContext.Provider>
  );
}
