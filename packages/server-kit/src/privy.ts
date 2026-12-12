import { createPublicKey, type KeyObject } from 'node:crypto';
import jwt from 'jsonwebtoken';

/**
 * Privy sign-in, verified locally. Privy signs a user's access token and identity token with the
 * app's ES256 key (issuer privy.io, audience = app id); the identity token carries the user's
 * linked accounts (wallets, email). Same checks as Privy's own server SDK (@privy-io/node), without
 * its dependency tree. The key comes from PRIVY_VERIFICATION_KEY (the PEM shown in the Privy
 * dashboard) or else the app's JWKS.
 */

export class PrivyAuthError extends Error {
  constructor(
    message: string,
    /** 401: the token is not a valid Privy token for this app. 403: valid, but no Solana wallet. */
    readonly status: 401 | 403 = 401,
  ) {
    super(message);
  }
}

export interface PrivyIdentity {
  userId: string;
  /** Linked Solana wallets, in the order Privy lists them. */
  solanaWallets: string[];
  /** An email Privy verified (email login or Google), if the user has one. */
  email: string | null;
}

/** The Privy app id, or null when Privy is not set up (then the Privy route refuses everything). */
export function privyAppId(): string | null {
  return process.env.NEXT_PUBLIC_PRIVY_APP_ID?.trim() || null;
}

type KeyFor = (kid: string | undefined) => Promise<KeyObject>;

let jwks: { appId: string; at: number; keys: Map<string, KeyObject> } | null = null;

/** The app's verification key: the env PEM if set, else the JWKS key named by the token's kid. */
function defaultKeyFor(appId: string): KeyFor {
  const pem = process.env.PRIVY_VERIFICATION_KEY?.trim();
  if (pem) {
    const key = createPublicKey(pem.replace(/\\n/g, '\n'));
    return async () => key;
  }
  return async (kid) => {
    // ponytail: one cached JWKS per process, refreshed hourly, or for a new kid at most once a minute
    // (junk tokens with made-up kids must not turn every request into a fetch)
    const age = jwks ? Date.now() - jwks.at : Infinity;
    if (!jwks || jwks.appId !== appId || age > 3_600_000 || (kid && !jwks.keys.has(kid) && age > 60_000)) {
      const res = await fetch(`https://api.privy.io/v1/apps/${encodeURIComponent(appId)}/jwks.json`, {
        signal: AbortSignal.timeout(5000),
      });
      if (!res.ok) throw new PrivyAuthError(`privy jwks ${res.status}`);
      const body = (await res.json()) as { keys?: (Record<string, unknown> & { kid?: string })[] };
      const keys = new Map<string, KeyObject>();
      for (const k of body.keys ?? []) if (k.kid) keys.set(k.kid, createPublicKey({ key: k as never, format: 'jwk' }));
      jwks = { appId, at: Date.now(), keys };
    }
    const key = (kid && jwks.keys.get(kid)) || (jwks.keys.size === 1 ? [...jwks.keys.values()][0] : undefined);
    if (!key) throw new PrivyAuthError('unknown privy signing key');
    return key;
  };
}

async function verifyPrivyJwt(token: string, appId: string, keyFor: KeyFor): Promise<jwt.JwtPayload> {
  const kid = jwt.decode(token, { complete: true })?.header.kid;
  const key = await keyFor(kid);
  try {
    // ES256 only: a token can never pick its own algorithm (blocks alg=none and HS256-with-the-public-key).
    const payload = jwt.verify(token, key, { algorithms: ['ES256'], issuer: 'privy.io', audience: appId });
    if (typeof payload === 'string' || typeof payload.sub !== 'string' || !payload.sub) throw new Error('no sub');
    return payload;
  } catch (e) {
    throw new PrivyAuthError(e instanceof jwt.TokenExpiredError ? 'privy token expired' : 'invalid privy token');
  }
}

const SOLANA_ADDRESS = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

/**
 * Verify a Privy access token plus the same user's identity token, and read the linked accounts.
 * Throws PrivyAuthError (status 401) for any bad token, (403) when the user has no Solana wallet.
 */
export async function verifyPrivyLogin(
  accessToken: string,
  identityToken: string,
  opts: { appId?: string; keyFor?: KeyFor } = {},
): Promise<PrivyIdentity> {
  const appId = opts.appId ?? privyAppId();
  if (!appId) throw new PrivyAuthError('privy not configured');
  const keyFor = opts.keyFor ?? defaultKeyFor(appId);
  const access = await verifyPrivyJwt(accessToken, appId, keyFor);
  const identity = await verifyPrivyJwt(identityToken, appId, keyFor);
  if (identity.sub !== access.sub) throw new PrivyAuthError('identity token is for another user');

  let linked: unknown;
  try {
    linked = JSON.parse(String(identity.linked_accounts));
  } catch {
    throw new PrivyAuthError('identity token has no linked accounts');
  }
  if (!Array.isArray(linked)) throw new PrivyAuthError('identity token has no linked accounts');

  const solanaWallets: string[] = [];
  let email: string | null = null;
  for (const a of linked as Record<string, unknown>[]) {
    if (a?.type === 'wallet' && a.chain_type === 'solana' && typeof a.address === 'string' && SOLANA_ADDRESS.test(a.address)) {
      solanaWallets.push(a.address);
    } else if (a?.type === 'email' && typeof a.address === 'string') {
      email = a.address;
    } else if (a?.type === 'google_oauth' && typeof a.email === 'string') {
      email ??= a.email;
    }
  }
  if (solanaWallets.length === 0) throw new PrivyAuthError('no solana wallet linked', 403);
  return { userId: access.sub!, solanaWallets, email: email && email.length <= 254 ? email.toLowerCase() : null };
}
