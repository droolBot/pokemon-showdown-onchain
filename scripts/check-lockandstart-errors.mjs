// Check: the formerly-silent lockAndStart death paths now report to BOTH players.
// Two fresh wallets (no saved teams) random-wager-match each other → the server
// must emit battle:error (no playable team / settings / escrow) to each, instead
// of leaving them stuck on "waiting…" forever (the June 2026 prod bug).
// Usage: node scripts/check-lockandstart-errors.mjs  (local stack must be up)
import { io } from 'socket.io-client';
import jwt from 'jsonwebtoken';
import { randomBytes } from 'node:crypto';
import bs58 from 'bs58';

const WS = process.env.WS_URL ?? 'http://localhost:3001';
const SECRET = process.env.JWT_SECRET ?? 'pokechain-dev-jwt-secret-2026-do-not-use-in-prod';

const mkKey = () => bs58.encode(randomBytes(32));
const TRANSPORT = process.env.TRANSPORT ?? 'websocket'; // 'polling' to test edge proxies
const mkSock = (pubkey) =>
  io(WS, { auth: { token: jwt.sign({ pubkey }, SECRET, { algorithm: 'HS256' }) }, transports: [TRANSPORT] });

const p1 = mkKey();
const p2 = mkKey();
const s1 = mkSock(p1);
const s2 = mkSock(p2);

const errors = { p1: null, p2: null };
s1.on('battle:error', (e) => { errors.p1 ??= e.message; });
s2.on('battle:error', (e) => { errors.p2 ??= e.message; });
s1.on('connect_error', (e) => { console.error('s1 connect_error', e.message); process.exit(1); });
s2.on('connect_error', (e) => { console.error('s2 connect_error', e.message); process.exit(1); });

const wager = { type: 'crypto', amount: 1000 };
await new Promise((r) => s1.on('connect', r));
await new Promise((r) => s2.on('connect', r));
s1.emit('queue:joinWager', { wager });
s2.emit('queue:joinWager', { wager });

const deadline = Date.now() + 15_000;
while (Date.now() < deadline && !(errors.p1 && errors.p2)) {
  await new Promise((r) => setTimeout(r, 250));
}
s1.close(); s2.close();

console.log('p1 error:', errors.p1);
console.log('p2 error:', errors.p2);
const ok =
  errors.p1 && errors.p2 &&
  /team|settings|escrow|ownership/i.test(errors.p1) &&
  /team|settings|escrow|ownership/i.test(errors.p2);
if (!ok) {
  console.error('FAIL: silent lockAndStart death — players got no error');
  process.exit(1);
}
console.log('PASS: both players were told why the battle could not start');
process.exit(0);
