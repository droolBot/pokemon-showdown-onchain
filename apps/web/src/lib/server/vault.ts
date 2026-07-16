import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { Keypair } from '@solana/web3.js';
import { keypairFromSecret } from '@battler/settlement';

let cached: Keypair | null | undefined;

/**
 * The vault hot wallet that holds the devnet cNFT inventory (same keypair as
 * the battle escrow): `ESCROW_SECRET_KEY` env in prod, `.runtime/escrow-devnet.json`
 * in local dev. Null when unconfigured → on-chain delivery is unavailable.
 */
export function loadVaultKeypair(): Keypair | null {
  if (cached !== undefined) return cached;
  const env = process.env.ESCROW_SECRET_KEY;
  if (env) {
    try { cached = keypairFromSecret(env); return cached; } catch { /* fall through to file */ }
  }
  for (const p of ['.runtime/escrow-devnet.json', '../../.runtime/escrow-devnet.json']) {
    const f = resolve(process.cwd(), p);
    if (existsSync(f)) {
      try {
        cached = Keypair.fromSecretKey(Uint8Array.from(JSON.parse(readFileSync(f, 'utf8')) as number[]));
        return cached;
      } catch { /* try next */ }
    }
  }
  cached = null;
  return null;
}
