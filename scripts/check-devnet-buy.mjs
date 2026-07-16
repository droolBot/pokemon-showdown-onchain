// Check: LIVE devnet market buy delivers a REAL devnet cNFT.
// Fresh wallet ← funded from vault → buys the cheapest in-stock listing via the
// deployed API → asserts DAS shows the buyer as the cNFT's owner.
// Usage: WEB_URL=https://… JWT_SECRET=… node scripts/check-devnet-buy.mjs
import { readFileSync } from 'node:fs';
import { Connection, Keypair, PublicKey, SystemProgram, Transaction } from '@solana/web3.js';
import jwt from 'jsonwebtoken';

const WEB = process.env.WEB_URL ?? 'http://localhost:3000';
const SECRET = process.env.JWT_SECRET ?? 'pokechain-dev-jwt-secret-2026-do-not-use-in-prod';
const rpc = readFileSync('apps/web/.env.local', 'utf8').match(/^HELIUS_DEVNET_RPC_URL=(.+)$/m)[1].trim();
const vault = Keypair.fromSecretKey(Uint8Array.from(JSON.parse(readFileSync('.runtime/escrow-devnet.json', 'utf8'))));

const buyer = Keypair.generate();
const token = jwt.sign({ pubkey: buyer.publicKey.toBase58() }, SECRET, { algorithm: 'HS256' });
const api = (path, init = {}) =>
  fetch(`${WEB}${path}`, { ...init, headers: { 'content-type': 'application/json', authorization: `Bearer ${token}`, ...init.headers } }).then(async (r) => {
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(`${path} ${r.status}: ${JSON.stringify(j).slice(0, 200)}`);
    return j;
  });

const conn = new Connection(rpc, 'confirmed');
console.log('buyer:', buyer.publicKey.toBase58());

// fund buyer from vault (devnet faucet is unreliable)
{
  const { blockhash, lastValidBlockHeight } = await conn.getLatestBlockhash('confirmed');
  const tx = new Transaction({ feePayer: vault.publicKey, blockhash, lastValidBlockHeight }).add(
    SystemProgram.transfer({ fromPubkey: vault.publicKey, toPubkey: buyer.publicKey, lamports: 300_000_000 }),
  );
  tx.sign(vault);
  const sig = await conn.sendRawTransaction(tx.serialize());
  await conn.confirmTransaction({ signature: sig, blockhash, lastValidBlockHeight }, 'confirmed');
  console.log('funded buyer with 0.3 SOL');
}

// vault inventory names (to pick a listing that is actually deliverable)
const das = (method, params) =>
  fetch(rpc, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }) })
    .then((r) => r.json()).then((j) => j.result);
const inv = await das('getAssetsByOwner', { ownerAddress: vault.publicKey.toBase58(), page: 1, limit: 1000 });
const invNames = new Set((inv?.items ?? []).map((a) => a.content?.metadata?.name).filter(Boolean));
console.log('vault holds', invNames.size, 'distinct card names');

const cards = [];
for (let page = 1; page <= 6; page++) {
  const r = await api(`/api/market/list?page=${page}`);
  cards.push(...(r.cards ?? []));
  if (!r.cards?.length) break;
}
const buyable = cards
  .filter((c) => c.canBuyInApp && c.listingId && invNames.has(c.name))
  .sort((a, b) => (a.priceSol ?? 9) - (b.priceSol ?? 9));
if (!buyable.length) { console.error('FAIL: no listing matches vault inventory; cards:', cards.length); process.exit(1); }
const listing = buyable[0];
console.log('buying:', listing.name, '@', listing.priceSol, 'SOL');

const buyTx = await api('/api/market/devnet-buy', { method: 'POST', body: JSON.stringify({ listingId: listing.listingId }) });
const tx = Transaction.from(Buffer.from(buyTx.txBase64, 'base64'));
// ATOMIC: payment + Bubblegum transfer in ONE tx; vault already signed its half.
if (tx.instructions.length < 2) { console.error('FAIL: buy tx is not atomic —', tx.instructions.length, 'instruction(s)'); process.exit(1); }
tx.partialSign(buyer); // keep the vault's signature
const paySig = await conn.sendRawTransaction(tx.serialize());
await conn.confirmTransaction(paySig, 'confirmed');
console.log('paid + received in one tx:', paySig);

const confirmed = await api('/api/market/devnet-confirm', {
  method: 'POST',
  body: JSON.stringify({ listingId: listing.listingId, signature: paySig, assetId: buyTx.assetId }),
});
console.log('server recorded:', confirmed.assetId);
if (confirmed.assetId !== buyTx.assetId) { console.error('FAIL: assetId mismatch'); process.exit(1); }

// the money assertion: DAS owner of the delivered cNFT == buyer
let owner = null;
for (let i = 0; i < 10; i++) {
  const asset = await das('getAsset', { id: confirmed.assetId });
  owner = asset?.ownership?.owner;
  if (owner === buyer.publicKey.toBase58()) break;
  await new Promise((r) => setTimeout(r, 2000));
}
console.log('on-chain owner:', owner);
if (owner !== buyer.publicKey.toBase58()) { console.error('FAIL: buyer does not own the cNFT'); process.exit(1); }
console.log('PASS: market buy delivered a real devnet cNFT to the buyer');
