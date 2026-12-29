/**
 * Attack checks against a running web app (default http://localhost:3000). Each line is PASS or
 * FAIL; exits 1 on any failure. Needs the app's JWT secret in env (JWT_SECRET) for forged-token
 * cases. Run from apps/web:  node --env-file=.env.local scripts/security-check.mjs [baseUrl]
 * The Privy cases (5b) need a test ES256 key pair the server trusts; `--privy-keys` prints one to
 * paste into the env file (test only: it replaces Privy's real key, so real Privy sign-in stops).
 */
import jwt from 'jsonwebtoken';
import { generateKeyPairSync, sign as edSign } from 'node:crypto';
import bs58 from 'bs58';
import { Keypair } from '@solana/web3.js';

if (process.argv[2] === '--privy-keys') {
  const k = generateKeyPairSync('ec', { namedCurve: 'P-256' });
  const line = (name, pem) => console.log(`${name}="${pem.trim().replace(/\n/g, '\\n')}"`);
  line('PRIVY_VERIFICATION_KEY', k.publicKey.export({ type: 'spki', format: 'pem' }));
  line('PRIVY_TEST_SIGNING_KEY', k.privateKey.export({ type: 'pkcs8', format: 'pem' }));
  process.exit(0);
}

const BASE = process.argv[2] ?? 'http://localhost:3000';
let failed = 0;
const check = (name, ok, detail = '') => {
  if (!ok) failed++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`);
};
const call = async (path, { token, method = 'GET', body, headers = {} } = {}) => {
  const r = await fetch(BASE + path, {
    method,
    headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}), ...headers },
    body: body === undefined ? undefined : JSON.stringify(body),
    redirect: 'manual',
  });
  let json = null;
  try { json = await r.json(); } catch { /* not json */ }
  return { status: r.status, json, headers: r.headers };
};

const A = Keypair.generate().publicKey.toBase58();
const B = Keypair.generate().publicKey.toBase58();
const sign = (pubkey, opts = {}) => jwt.sign({ pubkey }, process.env.JWT_SECRET, { algorithm: 'HS256', expiresIn: 600, ...opts });
const tokA = sign(A);
const forged = jwt.sign({ pubkey: A }, 'not-the-secret-at-all', { algorithm: 'HS256' });
const none = `${Buffer.from('{"alg":"none","typ":"JWT"}').toString('base64url')}.${Buffer.from(JSON.stringify({ pubkey: A })).toString('base64url')}.`;
const expired = sign(A, { expiresIn: -10 });

// 1. sessions
for (const p of ['/api/game/team', '/api/game/assets', '/api/profile', '/api/friends', '/api/market/listings', '/api/activity']) {
  check(`no token → 401 ${p}`, (await call(p)).status === 401);
}
for (const [label, t] of [['forged secret', forged], ['alg none', none], ['expired', expired]]) {
  check(`${label} token → 401`, (await call('/api/game/team', { token: t })).status === 401);
}
const both = await call('/api/profile', { token: tokA, headers: { cookie: `battler_session=${sign(B)}` } });
check('header wins over cookie (acts as the wallet the app chose)', both.json?.pubkey === A, both.json?.pubkey);

// 2. ownership and input validation
const fakeAsset = Keypair.generate().publicKey.toBase58();
check('team with a card you do not own → 4xx', [400, 403, 409].includes((await call('/api/game/team', { token: tokA, method: 'PUT', body: { assetIds: [fakeAsset] } })).status));
check('team with 7 cards → 400', (await call('/api/game/team', { token: tokA, method: 'PUT', body: { assetIds: Array.from({ length: 7 }, () => Keypair.generate().publicKey.toBase58()) } })).status === 400);
check('team with junk ids → 400', (await call('/api/game/team', { token: tokA, method: 'PUT', body: { assetIds: ['../../etc/passwd'] } })).status === 400);
for (const u of ['<script>x</script>', 'ab', 'a'.repeat(40), '1abc']) {
  check(`username "${u.slice(0, 12)}" refused`, (await call('/api/profile', { token: tokA, method: 'POST', body: { username: u } })).status === 400);
}
check('challenge yourself → 400', (await call('/api/challenge', { token: tokA, method: 'POST', body: { challengeePubkey: A, wager: { type: 'crypto', amount: 1000 } } })).status === 400);
for (const w of [{ type: 'crypto', amount: -5 }, { type: 'crypto', amount: 1.5 }, { type: 'crypto', amount: 1e30 }, { type: 'none' }, { type: 'card' }]) {
  check(`bad wager ${JSON.stringify(w)} → 400`, (await call('/api/challenge', { token: tokA, method: 'POST', body: { challengeePubkey: B, wager: w } })).status === 400);
}
for (const priceSol of [0, 1000, -1, 'x']) {
  check(`list at price ${priceSol} → 4xx`, (await call('/api/market/listings', { token: tokA, method: 'POST', body: { action: 'list', assetId: fakeAsset, priceSol } })).status >= 400);
}
check('cancel someone else\'s listing → 4xx', (await call('/api/market/listings', { token: tokA, method: 'POST', body: { action: 'cancel', id: '00000000-0000-0000-0000-000000000000' } })).status >= 400);
check('settings change by a player → 403', (await call('/api/settings', { token: tokA, method: 'PUT', body: { mode: 'mainnet' } })).status === 403);
check('portfolio with a bad owner → 400', (await call('/api/launch/portfolio?owner=bad')).status === 400);
const dex = await call('/api/pokedex?q=%22)%20OR%20name:*&filter=x');
check('Pokédex query injection does not crash', dex.status === 200 || dex.status === 502, String(dex.status));

// 3. proxies
for (const method of ['getProgramAccounts', 'requestAirdrop', 'getClusterNodes']) {
  check(`RPC proxy refuses ${method}`, (await call('/api/rpc?cluster=devnet', { method: 'POST', body: { jsonrpc: '2.0', id: 1, method, params: [] } })).status === 403);
}
for (const u of ['http://169.254.169.254/latest/meta-data', 'http://localhost:3000/api/health', 'file:///etc/passwd', 'https://evil.example/x.png']) {
  check(`image proxy refuses ${u.slice(0, 30)}`, (await call(`/api/cardimg?u=${encodeURIComponent(u)}`)).status === 400);
}
check('fighter pictures take a species, not a path', (await call('/api/cardimg?fighter=../../etc/passwd')).status === 400);

// 4. headers
const home = await fetch(BASE + '/');
const h = (k) => home.headers.get(k) ?? '';
check('CSP set, framing blocked', h('content-security-policy').includes("frame-ancestors 'none'") && h('x-frame-options') === 'DENY');
check('nosniff + referrer policy', h('x-content-type-options') === 'nosniff' && !!h('referrer-policy'));
check('no x-powered-by', !h('x-powered-by'));

// 5. sign-in: a real signature works once and only once
const kp = generateKeyPairSync('ed25519');
const pk = bs58.encode(Buffer.from(kp.publicKey.export({ format: 'jwk' }).x, 'base64url'));
const nonce = await call(`/api/auth/nonce?pubkey=${pk}&domain=localhost:3000`);
if (nonce.status === 200) {
  const signature = bs58.encode(edSign(null, Buffer.from(nonce.json.message), kp.privateKey));
  const first = await call('/api/auth/verify', { method: 'POST', body: { pubkey: pk, message: nonce.json.message, signature } });
  const again = await call('/api/auth/verify', { method: 'POST', body: { pubkey: pk, message: nonce.json.message, signature } });
  check('valid sign-in accepted', first.status === 200 && !!first.json?.token);
  check('replayed sign-in refused', again.status === 401);
  const wrongKey = await call('/api/auth/verify', { method: 'POST', body: { pubkey: A, message: nonce.json.message, signature } });
  check('signature from another wallet refused', wrongKey.status === 401);
} else check('nonce issued', false, String(nonce.status));

// 5b. Privy sign-in: only a genuine, unexpired Privy token pair for a user with a Solana wallet
// becomes a session. The server must trust a test key: run it with PRIVY_VERIFICATION_KEY = the
// public half and give this script PRIVY_TEST_SIGNING_KEY = the private half (PEMs, \n-escaped ok).
const privyCall = (accessToken, identityToken, wallet) => call('/api/auth/privy', { method: 'POST', body: { accessToken, identityToken, wallet } });
const pJunk = await privyCall('x.y.z', 'x.y.z');
if (pJunk.status === 503) {
  check('Privy off: sign-in route refuses every token', pJunk.json?.error === 'privy_disabled');
} else {
  check('Privy junk token → 401', pJunk.status === 401, String(pJunk.status));
  const pem = (v) => v?.replace(/\\n/g, '\n');
  const app = process.env.NEXT_PUBLIC_PRIVY_APP_ID ?? 'unknown-app';
  const rogue = generateKeyPairSync('ec', { namedCurve: 'P-256' }).privateKey;
  const pSign = (claims, o = {}, key = pem(process.env.PRIVY_TEST_SIGNING_KEY)) =>
    jwt.sign({ sid: 'check', ...claims }, key, { algorithm: 'ES256', issuer: 'privy.io', audience: app, subject: 'did:privy:check', expiresIn: 600, ...o });
  const C = Keypair.generate().publicKey.toBase58();
  const idTok = (accounts, o) => pSign({ linked_accounts: JSON.stringify(accounts) }, o);
  const solAccounts = [{ type: 'email', address: 'check@example.com' }, { type: 'wallet', chain_type: 'solana', address: C, wallet_client_type: 'privy' }];

  check('Privy forged token (another key) → 401', (await privyCall(pSign({}, {}, rogue), pSign({ linked_accounts: JSON.stringify(solAccounts) }, {}, rogue))).status === 401);
  if (!process.env.PRIVY_TEST_SIGNING_KEY || !process.env.PRIVY_VERIFICATION_KEY) {
    check('Privy trusted-key cases', false, 'set PRIVY_TEST_SIGNING_KEY + PRIVY_VERIFICATION_KEY (server and here)');
  } else {
    const good = idTok(solAccounts);
    check('Privy expired token → 401', (await privyCall(pSign({}, { expiresIn: -10 }), good)).status === 401);
    check('Privy token for another app → 401', (await privyCall(pSign({}, { audience: 'other-app' }), good)).status === 401);
    check('Privy HS256 with the public key → 401', (await privyCall(jwt.sign({ sub: 'did:privy:check', iss: 'privy.io', aud: app }, pem(process.env.PRIVY_VERIFICATION_KEY), { algorithm: 'HS256' }), good)).status === 401);
    check('Privy identity token of another user → 401', (await privyCall(pSign({}), idTok(solAccounts, { subject: 'did:privy:other' }))).status === 401);
    const noSol = await privyCall(pSign({}), idTok([{ type: 'email', address: 'check@example.com' }, { type: 'wallet', chain_type: 'ethereum', address: '0x0000000000000000000000000000000000000001' }]));
    check('Privy user without a Solana wallet → rejected', noSol.status === 403, String(noSol.status));
    const ok = await privyCall(pSign({}), good, A); // asks for a wallet it does not have: gets its own
    const me = ok.json?.token ? await call('/api/profile', { token: ok.json.token }) : null;
    check('Privy valid sign-in → session for its own linked wallet', ok.status === 200 && ok.json?.pubkey === C && me?.json?.pubkey === C, `${ok.status} ${ok.json?.pubkey}`);
  }
}

// 6. rate limit on sign-in nonces
const burst = await Promise.all(Array.from({ length: 14 }, () => call(`/api/auth/nonce?pubkey=${B}&domain=localhost:3000`)));
check('nonce endpoint rate limited', burst.some((r) => r.status === 429), burst.map((r) => r.status).join(','));

// 7. login ?next= cannot redirect off-site (same rule as app/login/page.tsx)
const safe = (next) => /^\/(?!\/)[\w\-/]*$/.test(next) && next !== '/login';
for (const n of ['//evil.com', '/\\evil.com', 'https://evil.com', 'javascript:alert(1)', '/%2F%2Fevil.com']) check(`login next refuses ${n}`, !safe(n));
check('login next allows /battle', safe('/battle'));

console.log(failed ? `\n${failed} FAILED` : '\nALL PASSED');
process.exit(failed ? 1 : 0);
