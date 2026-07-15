// Check: Wonder Trade socket surface — a bogus asset must yield a LOUD error.
import { io } from 'socket.io-client';
import jwt from 'jsonwebtoken';
import { randomBytes } from 'node:crypto';
import bs58 from 'bs58';

const SECRET = process.env.JWT_SECRET ?? 'pokechain-dev-jwt-secret-2026-do-not-use-in-prod';
const pk = bs58.encode(randomBytes(32));
const s = io(process.env.WS_URL ?? 'http://localhost:3001', {
  auth: { token: jwt.sign({ pubkey: pk }, SECRET, { algorithm: 'HS256' }) },
  transports: ['websocket'],
});
let err = null;
s.on('wonder:update', (p) => { if (p.status === 'error') err = p.message; });
await new Promise((r) => s.on('connect', r));
s.emit('wonder:intent', { assetId: 'not-a-real-asset' });
const t0 = Date.now();
while (Date.now() - t0 < 8000 && !err) await new Promise((r) => setTimeout(r, 200));
s.emit('wonder:leave'); // must not crash the server
await new Promise((r) => setTimeout(r, 500));
s.close();
console.log('error message:', err);
if (!err || !/own/i.test(err)) { console.error('FAIL'); process.exit(1); }
console.log('PASS: wonder trade rejects non-owned assets loudly');
