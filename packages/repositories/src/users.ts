import { eloUpdate } from '@battler/core';
import { query, withTransaction } from '@battler/server-kit';

export interface UserRecord {
  pubkey: string;
  rating: number;
  ledgerBalance: number;
  suspended: boolean;
  username: string | null;
}

export interface PublicUser {
  pubkey: string;
  username: string | null;
  rating: number;
}

/** Usernames: 3–20 chars, letters/numbers/_ , must start with a letter. */
const USERNAME_RE = /^[a-zA-Z][a-zA-Z0-9_]{2,19}$/;
export function isValidUsername(name: unknown): name is string {
  return typeof name === 'string' && USERNAME_RE.test(name);
}

interface UserDbRow {
  pubkey: string;
  rating: number;
  ledger_balance: string;
  suspended: boolean;
  username: string | null;
}

export async function ensureUser(pubkey: string): Promise<void> {
  await query('INSERT INTO users (pubkey) VALUES ($1) ON CONFLICT (pubkey) DO NOTHING', [pubkey]);
}

export async function getUser(pubkey: string): Promise<UserRecord | null> {
  const res = await query<UserDbRow>(
    'SELECT pubkey, rating, ledger_balance, suspended, username FROM users WHERE pubkey = $1',
    [pubkey],
  );
  const r = res.rows[0];
  if (!r) return null;
  return { pubkey: r.pubkey, rating: r.rating, ledgerBalance: Number(r.ledger_balance), suspended: r.suspended, username: r.username };
}

/** Move both trainers' ratings after a battle (`scoreA`: 1 if A won, 0 if A lost, 0.5 for a tie). */
export async function rateBattle(a: string, b: string, scoreA: 0 | 0.5 | 1): Promise<void> {
  await withTransaction(async (client) => {
    const res = await client.query<{ pubkey: string; rating: number }>(
      'SELECT pubkey, rating FROM users WHERE pubkey = ANY($1) ORDER BY pubkey FOR UPDATE',
      [[a, b]],
    );
    const ra = res.rows.find((r) => r.pubkey === a)?.rating;
    const rb = res.rows.find((r) => r.pubkey === b)?.rating;
    if (ra == null || rb == null) return;
    const [na, nb] = eloUpdate(ra, rb, scoreA);
    await client.query('UPDATE users SET rating = $2 WHERE pubkey = $1', [a, na]);
    await client.query('UPDATE users SET rating = $2 WHERE pubkey = $1', [b, nb]);
  });
}

/** Set (or change) the caller's unique username. Returns false if it's taken. */
export async function setUsername(pubkey: string, username: string): Promise<{ ok: boolean; reason?: string }> {
  if (!isValidUsername(username)) return { ok: false, reason: 'invalid' };
  await ensureUser(pubkey);
  // someone else already owns this handle (case-insensitive)?
  const taken = await query<{ pubkey: string }>(
    'SELECT pubkey FROM users WHERE lower(username) = lower($1) AND pubkey <> $2',
    [username, pubkey],
  );
  if (taken.rows.length > 0) return { ok: false, reason: 'taken' };
  await query('UPDATE users SET username = $2 WHERE pubkey = $1', [pubkey, username]);
  return { ok: true };
}

/** Resolve a username (case-insensitive) → pubkey. */
export async function getByUsername(username: string): Promise<PublicUser | null> {
  const res = await query<{ pubkey: string; username: string | null; rating: number }>(
    'SELECT pubkey, username, rating FROM users WHERE lower(username) = lower($1)',
    [username],
  );
  return res.rows[0] ?? null;
}

/** Prefix-search trainers by username (for the battle opponent picker). */
export async function searchByUsername(q: string, limit = 8): Promise<PublicUser[]> {
  const term = q.trim().toLowerCase().replace(/[^a-z0-9_]/g, '').slice(0, 20);
  if (term.length < 1) return [];
  const res = await query<{ pubkey: string; username: string | null; rating: number }>(
    `SELECT pubkey, username, rating FROM users
       WHERE username IS NOT NULL AND lower(username) LIKE $1
       ORDER BY (lower(username) = $2) DESC, username ASC LIMIT $3`,
    [`${term}%`, term, Math.min(limit, 20)],
  );
  return res.rows;
}

/** Discoverable trainer roster — named trainers, best rating first (lobby browse). */
export async function listUsers(limit = 50): Promise<PublicUser[]> {
  const res = await query<{ pubkey: string; username: string | null; rating: number }>(
    `SELECT pubkey, username, rating FROM users
       WHERE username IS NOT NULL
       ORDER BY rating DESC, created_at DESC LIMIT $1`,
    [Math.min(limit, 100)],
  );
  return res.rows;
}

/** Batch-fetch display names for a set of pubkeys (friends list, lobbies). */
export async function getPublicUsers(pubkeys: string[]): Promise<PublicUser[]> {
  if (pubkeys.length === 0) return [];
  const res = await query<{ pubkey: string; username: string | null; rating: number }>(
    'SELECT pubkey, username, rating FROM users WHERE pubkey = ANY($1)',
    [pubkeys],
  );
  return res.rows;
}

/* ------------------------------------------------------------------------- */
/* Accounts: the profile behind a wallet (Privy user, verified email, display */
/* name, email preferences). Same table as db/schema.sql, created on first use. */
/* ------------------------------------------------------------------------- */

export interface Account {
  pubkey: string;
  privyUserId: string | null;
  email: string | null;
  displayName: string | null;
  emailBattles: boolean;
  emailPayouts: boolean;
  onboardedAt: string | null;
  createdAt: string;
  lastLoginAt: string;
}

const ACCOUNTS_DDL = `CREATE TABLE IF NOT EXISTS accounts (
  pubkey          TEXT PRIMARY KEY REFERENCES users(pubkey),
  privy_user_id   TEXT,
  email           TEXT,
  display_name    TEXT,
  email_battles   BOOLEAN NOT NULL DEFAULT TRUE,
  email_payouts   BOOLEAN NOT NULL DEFAULT TRUE,
  onboarded_at    TIMESTAMPTZ,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_login_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
)`;

let accountsReady: Promise<void> | null = null;
function ensureAccounts(): Promise<void> {
  accountsReady ??= query(ACCOUNTS_DDL).then(
    () => undefined,
    (e) => {
      accountsReady = null;
      throw e;
    },
  );
  return accountsReady;
}

interface AccountRow {
  pubkey: string;
  privy_user_id: string | null;
  email: string | null;
  display_name: string | null;
  email_battles: boolean;
  email_payouts: boolean;
  onboarded_at: Date | null;
  created_at: Date;
  last_login_at: Date;
}
const toAccount = (r: AccountRow): Account => ({
  pubkey: r.pubkey,
  privyUserId: r.privy_user_id,
  email: r.email,
  displayName: r.display_name,
  emailBattles: r.email_battles,
  emailPayouts: r.email_payouts,
  onboardedAt: r.onboarded_at?.toISOString() ?? null,
  createdAt: r.created_at.toISOString(),
  lastLoginAt: r.last_login_at.toISOString(),
});

/** Display names: 1–32 letters, numbers, spaces and . _ ' - */
const DISPLAY_NAME_RE = /^[\p{L}\p{N} ._'-]{1,32}$/u;
export function isValidDisplayName(name: unknown): name is string {
  return typeof name === 'string' && DISPLAY_NAME_RE.test(name) && name.trim() === name;
}

export async function getAccount(pubkey: string): Promise<Account | null> {
  await ensureAccounts();
  const res = await query<AccountRow>('SELECT * FROM accounts WHERE pubkey = $1', [pubkey]);
  return res.rows[0] ? toAccount(res.rows[0]) : null;
}

/** A Privy sign-in: link the wallet's account to the Privy user and keep Privy's verified email. */
export async function recordPrivyLogin(pubkey: string, privyUserId: string, email: string | null): Promise<Account> {
  await ensureUser(pubkey);
  await ensureAccounts();
  const res = await query<AccountRow>(
    `INSERT INTO accounts (pubkey, privy_user_id, email) VALUES ($1, $2, $3)
     ON CONFLICT (pubkey) DO UPDATE SET privy_user_id = EXCLUDED.privy_user_id,
       email = COALESCE(EXCLUDED.email, accounts.email), last_login_at = NOW()
     RETURNING *`,
    [pubkey, privyUserId, email],
  );
  return toAccount(res.rows[0]!);
}

/** A wallet (SIWS) sign-in: note the login on the wallet's account, if it has one. */
export async function touchLogin(pubkey: string): Promise<void> {
  await ensureAccounts();
  await query('UPDATE accounts SET last_login_at = NOW() WHERE pubkey = $1', [pubkey]);
}

/** Change the caller's display name / email preferences (creates the account row if needed). */
export async function updateAccount(
  pubkey: string,
  p: { displayName?: string | null; emailBattles?: boolean; emailPayouts?: boolean },
): Promise<Account> {
  await ensureUser(pubkey);
  await ensureAccounts();
  const res = await query<AccountRow>(
    `INSERT INTO accounts (pubkey, display_name, email_battles, email_payouts)
       VALUES ($1, $3, COALESCE($4, TRUE), COALESCE($5, TRUE))
     ON CONFLICT (pubkey) DO UPDATE SET
       display_name = CASE WHEN $2 THEN EXCLUDED.display_name ELSE accounts.display_name END,
       email_battles = COALESCE($4, accounts.email_battles),
       email_payouts = COALESCE($5, accounts.email_payouts)
     RETURNING *`,
    [pubkey, p.displayName !== undefined, p.displayName ?? null, p.emailBattles ?? null, p.emailPayouts ?? null],
  );
  return toAccount(res.rows[0]!);
}

/** Finish sign-up. Returns the account the first time only (so the welcome email goes once). */
export async function markOnboarded(pubkey: string): Promise<Account | null> {
  await ensureAccounts();
  const res = await query<AccountRow>(
    'UPDATE accounts SET onboarded_at = NOW() WHERE pubkey = $1 AND onboarded_at IS NULL RETURNING *',
    [pubkey],
  );
  return res.rows[0] ? toAccount(res.rows[0]) : null;
}

export async function isSuspended(pubkey: string): Promise<boolean> {
  const res = await query<{ suspended: boolean }>('SELECT suspended FROM users WHERE pubkey = $1', [pubkey]);
  return res.rows[0]?.suspended ?? false;
}

export async function setSuspended(pubkey: string, suspended: boolean): Promise<void> {
  await query('UPDATE users SET suspended = $2 WHERE pubkey = $1', [pubkey, suspended]);
}

/** Debit fake credits for a purchase. Atomic + balance-guarded; writes a ledger row. */
export async function spend(
  pubkey: string,
  amount: number,
  reason = 'purchase',
): Promise<{ ok: boolean; balance: number }> {
  const upd = await query<{ ledger_balance: string }>(
    'UPDATE users SET ledger_balance = ledger_balance - $2 WHERE pubkey = $1 AND ledger_balance >= $2 RETURNING ledger_balance',
    [pubkey, amount],
  );
  if (upd.rows.length === 0) {
    const u = await getUser(pubkey);
    return { ok: false, balance: u?.ledgerBalance ?? 0 };
  }
  const balanceAfter = Number(upd.rows[0]!.ledger_balance);
  await query(
    'INSERT INTO ledger_entries (user_pubkey, delta, balance_after, reason) VALUES ($1, $2, $3, $4)',
    [pubkey, -amount, balanceAfter, reason],
  );
  return { ok: true, balance: balanceAfter };
}

/** Dev faucet: credit fake balance + write a ledger row (so balances reconcile). */
export async function faucet(pubkey: string, amount: number): Promise<number> {
  const upd = await query<{ ledger_balance: string }>(
    'UPDATE users SET ledger_balance = ledger_balance + $2 WHERE pubkey = $1 RETURNING ledger_balance',
    [pubkey, amount],
  );
  const balanceAfter = Number(upd.rows[0]?.ledger_balance ?? 0);
  await query(
    "INSERT INTO ledger_entries (user_pubkey, delta, balance_after, reason) VALUES ($1, $2, $3, 'faucet')",
    [pubkey, amount, balanceAfter],
  );
  return balanceAfter;
}
