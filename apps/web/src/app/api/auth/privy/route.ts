import { NextResponse, type NextRequest } from 'next/server';
import { authFailures, PrivyAuthError, privyAppId, signSession, verifyPrivyLogin } from '@battler/server-kit';
import { users } from '@battler/repositories';
import { enforceRateLimit } from '@/lib/server/ratelimit';
import { setSessionCookie } from '@/lib/server/session';

export const runtime = 'nodejs';

/**
 * POST /api/auth/privy { accessToken, identityToken, wallet? } — swap a Privy sign-in for the app's
 * own session JWT, bound to the user's linked Solana wallet (`wallet` picks one when several are
 * linked). Every auth-gated route then works exactly as after a wallet (SIWS) sign-in.
 */
export async function POST(req: NextRequest) {
  const limited = await enforceRateLimit(req, 'auth-privy', 10, 60_000);
  if (limited) return limited;
  if (!privyAppId()) return NextResponse.json({ error: 'privy_disabled' }, { status: 503 });

  const body = (await req.json().catch(() => null)) as
    | { accessToken?: unknown; identityToken?: unknown; wallet?: unknown }
    | null;
  const { accessToken, identityToken, wallet } = body ?? {};
  if (typeof accessToken !== 'string' || typeof identityToken !== 'string' || accessToken.length > 4096 || identityToken.length > 16_384) {
    authFailures.inc();
    return NextResponse.json({ error: 'bad request' }, { status: 400 });
  }

  let who;
  try {
    who = await verifyPrivyLogin(accessToken, identityToken);
  } catch (e) {
    authFailures.inc();
    if (e instanceof PrivyAuthError) {
      return NextResponse.json({ error: e.status === 403 ? 'no_solana_wallet' : 'invalid privy token' }, { status: e.status });
    }
    throw e;
  }

  const pubkey = typeof wallet === 'string' && who.solanaWallets.includes(wallet) ? wallet : who.solanaWallets[0]!;
  const account = await users.recordPrivyLogin(pubkey, who.userId, who.email);

  const token = signSession(pubkey);
  const res = NextResponse.json({ token, pubkey, onboarded: !!account.onboardedAt });
  setSessionCookie(res, token);
  return res;
}
