import { Connection, Keypair, PublicKey } from '@solana/web3.js';
import * as fs from 'node:fs';

const RPC = process.argv[process.argv.indexOf('--rpc') + 1] ?? 'https://api.devnet.solana.com';
const KP_FILE = process.argv[process.argv.indexOf('--keypair') + 1] ?? '/tmp/sv151-devnet-payer.json';

async function main() {
  const connection = new Connection(RPC, 'confirmed');
  let payer: Keypair;
  if (fs.existsSync(KP_FILE)) {
    payer = Keypair.fromSecretKey(Uint8Array.from(JSON.parse(fs.readFileSync(KP_FILE, 'utf8'))));
    console.log('loaded keypair:', payer.publicKey.toBase58());
  } else {
    payer = Keypair.generate();
    fs.writeFileSync(KP_FILE, JSON.stringify(Array.from(payer.secretKey)));
    console.log('new keypair:', payer.publicKey.toBase58());
  }

  let bal = await connection.getBalance(payer.publicKey);
  console.log('current balance:', bal / 1e9, 'SOL');
  if (bal > 5e9) { console.log('already funded'); return; }

  for (let i = 0; i < 12 && bal < 4e9; i++) {
    try {
      console.log(`airdrop attempt ${i + 1}...`);
      const sig = await connection.requestAirdrop(payer.publicKey, 2e9);
      await connection.confirmTransaction(sig, 'confirmed');
      bal = await connection.getBalance(payer.publicKey);
      console.log('  balance now:', bal / 1e9, 'SOL');
    } catch (e) {
      console.log('  failed:', e instanceof Error ? e.message : e);
    }
    if (bal < 4e9) await new Promise((r) => setTimeout(r, 8000));
  }
  console.log('final balance:', bal / 1e9, 'SOL', 'pubkey:', payer.publicKey.toBase58());
}
main().catch((e) => { console.error('fatal', e); process.exit(1); });
