/**
 * Clone the mainnet Phygitals Pokémon-card cNFT collection onto DEVNET.
 *
 *  1. Fetches the mainnet collection roster via Helius DAS (getAssetsByGroup).
 *  2. Creates (once) a devnet Bubblegum tree owned by the vault (escrow) wallet
 *     — persisted in .runtime/devnet-tree.json so reruns reuse it.
 *  3. Mints N distinct playable cards × M copies to the vault, reusing each
 *     card's ORIGINAL metadata URI (same name/image/attributes as mainnet).
 *  4. Upserts one devnet-market listing per card (stock = copies minted).
 *
 * The app treats the tree id as the collection id (filterSupportedCollections
 * matches compression.tree), so add the printed tree to PHYGITALS_COLLECTION_MINTS.
 *
 * Usage:  pnpm exec tsx scripts/devnet-clone-collection.mts [--cards 120] [--copies 3] [--db <postgres url>] [--seed-only]
 * ponytail: mints a capped subset, not all ~10k mainnet assets — devnet minting
 * is ~1-2 tx/s; bump --cards/--copies when a bigger roster matters.
 */
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { createHash } from 'node:crypto';
import { Client } from 'pg';
import { createUmi } from '@metaplex-foundation/umi-bundle-defaults';
import { keypairIdentity, generateSigner, publicKey, none } from '@metaplex-foundation/umi';
import { createTree, mintV1, mplBubblegum } from '@metaplex-foundation/mpl-bubblegum';
import { normalizeCardName } from '../packages/card-parser/src/index.js';

// ---- args / env ------------------------------------------------------------
const arg = (name: string, dflt: string) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > -1 ? process.argv[i + 1]! : dflt;
};
const CARDS = Number(arg('cards', '120'));
const COPIES = Number(arg('copies', '3'));
const SEED_ONLY = process.argv.includes('--seed-only');

const envText = ['.env', 'apps/web/.env.local']
  .map((p) => { try { return readFileSync(resolve(p), 'utf8'); } catch { return ''; } })
  .join('\n');
const env = (k: string) => {
  const m = [...envText.matchAll(new RegExp(`^${k}=(.*)$`, 'gm'))].at(-1); // last file wins
  return (process.env[k] ?? m?.[1] ?? '').trim().replace(/^"|"$/g, '');
};
const MAINNET_RPC = env('HELIUS_RPC_URL');
const DEVNET_RPC = env('HELIUS_DEVNET_RPC_URL');
const COLLECTION = env('PHYGITALS_COLLECTION_MINTS').split(',')[0]?.trim() || 'BSG6DyEihFFtfvxtL9mKYsvTwiZXB1rq5gARMTJC2xAM';
const DB_URL = arg('db', env('DATABASE_URL') || 'postgres://battler:battler@localhost:5432/battler');
if (!MAINNET_RPC || !DEVNET_RPC) { console.error('Need HELIUS_RPC_URL + HELIUS_DEVNET_RPC_URL'); process.exit(1); }

// ---- vault (escrow) keypair ------------------------------------------------
const secretPath = ['.runtime/escrow-devnet.json', '../../.runtime/escrow-devnet.json'].map((p) => resolve(p)).find(existsSync);
const secret: number[] = process.env.ESCROW_SECRET_KEY
  ? JSON.parse(process.env.ESCROW_SECRET_KEY)
  : JSON.parse(readFileSync(secretPath!, 'utf8'));

// ---- DAS roster from mainnet ----------------------------------------------
interface RosterCard { name: string; uri: string; image: string | null; attributes: unknown[]; speciesId: string }
async function das<T>(rpc: string, method: string, params: unknown): Promise<T> {
  const res = await fetch(rpc, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
  });
  const j = (await res.json()) as { result?: T; error?: { message?: string } };
  if (j.error || j.result == null) throw new Error(`${method}: ${j.error?.message ?? 'no result'}`);
  return j.result;
}

async function fetchRoster(): Promise<RosterCard[]> {
  const seen = new Map<string, RosterCard>();
  for (let page = 1; page <= 40 && seen.size < CARDS; page++) {
    const r = await das<{ items: any[] }>(MAINNET_RPC, 'getAssetsByGroup', {
      groupKey: 'collection', groupValue: COLLECTION, page, limit: 1000,
    });
    if (!r.items.length) break;
    for (const a of r.items) {
      const name: string = a.content?.metadata?.name ?? '';
      const uri: string = a.content?.json_uri ?? '';
      if (!name || !uri || seen.has(name)) continue;
      const norm = normalizeCardName(name);
      if (!norm.playable || !norm.speciesId) continue; // battle-usable Pokémon only
      seen.set(name, {
        name,
        uri,
        image: a.content?.links?.image ?? a.content?.files?.[0]?.uri ?? null,
        attributes: a.content?.metadata?.attributes ?? [],
        speciesId: norm.speciesId,
      });
      if (seen.size >= CARDS) break;
    }
  }
  return [...seen.values()];
}

// ---- mint on devnet ----------------------------------------------------------
const truncate32 = (s: string) => { let out = s; while (Buffer.byteLength(out) > 32) out = out.slice(0, -1); return out; };
const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '').slice(0, 60);
/** Deterministic sim price: 0.02–0.2 SOL from the card name. */
const priceLamports = (name: string) =>
  20_000_000 + (parseInt(createHash('sha256').update(name).digest('hex').slice(0, 6), 16) % 181) * 1_000_000;

async function main() {
  const roster = await fetchRoster();
  console.log(`mainnet roster: ${roster.length} distinct playable cards`);
  if (!roster.length) throw new Error('empty roster — check HELIUS_RPC_URL / collection');

  const umi = createUmi(DEVNET_RPC).use(mplBubblegum());
  const kp = umi.eddsa.createKeypairFromSecretKey(Uint8Array.from(secret));
  umi.use(keypairIdentity(kp));
  const vault = kp.publicKey;
  console.log('vault:', vault);

  let tree: string;
  const treeFile = resolve('.runtime/devnet-tree.json');
  if (existsSync(treeFile)) {
    tree = JSON.parse(readFileSync(treeFile, 'utf8')).tree;
    console.log('reusing tree:', tree);
  } else if (SEED_ONLY) {
    throw new Error('--seed-only but no .runtime/devnet-tree.json yet');
  } else {
    const bal = await umi.rpc.getBalance(vault);
    console.log('vault balance:', Number(bal.basisPoints) / 1e9, 'SOL');
    if (Number(bal.basisPoints) < 0.5e9) {
      console.log('airdropping 2 SOL…');
      try { await umi.rpc.airdrop(vault, { basisPoints: 2_000_000_000n, identifier: 'SOL', decimals: 9 }); }
      catch (e) { console.error('airdrop failed (faucet dry?) — fund the vault manually:', vault); throw e; }
    }
    const merkleTree = generateSigner(umi);
    const builder = await createTree(umi, { merkleTree, maxDepth: 14, maxBufferSize: 64 });
    await builder.sendAndConfirm(umi);
    tree = merkleTree.publicKey;
    writeFileSync(treeFile, JSON.stringify({ tree, createdAt: new Date().toISOString() }));
    console.log('created tree:', tree);
  }

  if (!SEED_ONLY) {
    let minted = 0;
    for (const card of roster) {
      for (let c = 0; c < COPIES; c++) {
        try {
          await mintV1(umi, {
            leafOwner: publicKey(vault),
            merkleTree: publicKey(tree),
            metadata: {
              name: truncate32(card.name),
              uri: card.uri, // original mainnet metadata — same image/attributes
              sellerFeeBasisPoints: 0,
              collection: none(),
              creators: [],
            },
          }).sendAndConfirm(umi, { confirm: { commitment: 'confirmed' } });
          minted++;
          if (minted % 25 === 0) console.log(`minted ${minted}…`);
        } catch (e) {
          console.error(`mint failed (${card.name} #${c}): ${e instanceof Error ? e.message.slice(0, 90) : e}`);
        }
      }
    }
    console.log(`minted ${minted} cNFTs to vault`);
  }

  // ---- market catalog: one listing per card, stock = copies -----------------
  const db = new Client({ connectionString: DB_URL, ssl: DB_URL.includes('localhost') ? undefined : { rejectUnauthorized: false } });
  await db.connect();
  for (const [i, card] of roster.entries()) {
    await db.query(
      `INSERT INTO devnet_market_catalog
         (listing_id, name, species_id, image, attributes, price_lamports, stock_total, stock_remaining, tcg_ref, phygitals_url, magiceden_url, sort_order)
       VALUES ($1,$2,$3,$4,$5::jsonb,$6,$7,$7,NULL,'https://phygitals.com/marketplace','https://magiceden.io/marketplace/phygitals',$8)
       ON CONFLICT (listing_id) DO UPDATE
         SET stock_total = EXCLUDED.stock_total, stock_remaining = EXCLUDED.stock_remaining,
             image = EXCLUDED.image, attributes = EXCLUDED.attributes, price_lamports = EXCLUDED.price_lamports`,
      [slug(card.name), truncate32(card.name), card.speciesId, card.image, JSON.stringify(card.attributes), priceLamports(card.name), COPIES, i],
    );
  }
  console.log(`catalog: ${roster.length} listings upserted → ${DB_URL.replace(/:\/\/[^@]*@/, '://<cred>@')}`);
  await db.end();

  console.log('\nDONE. Add this tree id to PHYGITALS_COLLECTION_MINTS (comma-separated):');
  console.log('  TREE =', tree);
}

main().catch((e) => { console.error('FAIL:', e); process.exit(1); });
