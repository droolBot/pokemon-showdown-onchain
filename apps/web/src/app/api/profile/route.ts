import { NextResponse, type NextRequest } from 'next/server';
import { users } from '@battler/repositories';
import { appUrl, sendEmail } from '@battler/server-kit';
import { requireAuth } from '@/lib/server/session';
import { enforceRateLimit } from '@/lib/server/ratelimit';

export const runtime = 'nodejs';

/** GET /api/profile — the signed-in user's profile (username + rating) and account (email, display name). */
export async function GET(req: NextRequest) {
  const auth = requireAuth(req);
  if (auth instanceof NextResponse) return auth;
  await users.ensureUser(auth.pubkey);
  const [u, account] = await Promise.all([users.getUser(auth.pubkey), users.getAccount(auth.pubkey)]);
  return NextResponse.json({
    pubkey: auth.pubkey,
    username: u?.username ?? null,
    rating: u?.rating ?? 1000,
    account,
  });
}

/**
 * POST /api/profile { username?, displayName?, emailBattles?, emailPayouts?, onboard? } — claim or
 * change the username, edit the account, and (onboard) finish sign-up, which sends the welcome email.
 */
export async function POST(req: NextRequest) {
  const auth = requireAuth(req);
  if (auth instanceof NextResponse) return auth;
  const limited = await enforceRateLimit(req, 'set-username', 10, 60_000);
  if (limited) return limited;

  const body = (await req.json().catch(() => null)) as {
    username?: unknown; displayName?: unknown; emailBattles?: unknown; emailPayouts?: unknown; onboard?: unknown;
  } | null;
  if (!body) return NextResponse.json({ error: 'bad request' }, { status: 400 });

  const displayName = typeof body.displayName === 'string' ? body.displayName.trim() : body.displayName;
  if (displayName !== undefined && displayName !== null && displayName !== '' && !users.isValidDisplayName(displayName)) {
    return NextResponse.json({ error: 'Display name: up to 32 letters, numbers, spaces and . _ \' -' }, { status: 400 });
  }
  for (const k of ['emailBattles', 'emailPayouts'] as const) {
    if (body[k] !== undefined && typeof body[k] !== 'boolean') return NextResponse.json({ error: `${k} must be true or false` }, { status: 400 });
  }

  let username: string | undefined;
  if (body.username !== undefined || body.onboard) {
    username = typeof body.username === 'string' ? body.username.trim() : '';
    if (!users.isValidUsername(username)) {
      return NextResponse.json(
        { error: 'Username must be 3–20 characters, start with a letter, and use only letters, numbers or _.' },
        { status: 400 },
      );
    }
    const res = await users.setUsername(auth.pubkey, username);
    if (!res.ok) {
      return NextResponse.json(
        { error: res.reason === 'taken' ? 'That username is already taken.' : 'Invalid username.' },
        { status: 409 },
      );
    }
  }

  const accountChange = displayName !== undefined || body.emailBattles !== undefined || body.emailPayouts !== undefined;
  let account = accountChange
    ? await users.updateAccount(auth.pubkey, {
        displayName: displayName === undefined ? undefined : (displayName as string | null) || null,
        emailBattles: body.emailBattles as boolean | undefined,
        emailPayouts: body.emailPayouts as boolean | undefined,
      })
    : null;

  if (body.onboard) {
    const first = await users.markOnboarded(auth.pubkey);
    if (first?.email) {
      void sendEmail({
        to: first.email,
        subject: `Welcome to Pokémon Showdown Onchain, @${username}`,
        text:
          `Hi ${first.displayName ?? username},\n\n` +
          `Your trainer account is ready. You're @${username}, and your Solana wallet is ${auth.pubkey}.\n\n` +
          `Build a team from your cards: ${appUrl()}/team\nFind a battle: ${appUrl()}/battle\nBuy a card: ${appUrl()}/market\n\n` +
          'We email you battle results and payout receipts. You can turn either off in Settings.',
      });
    }
    account = first ?? account;
  }

  return NextResponse.json({ ok: true, username: username ?? null, account: account ?? (await users.getAccount(auth.pubkey)) });
}
