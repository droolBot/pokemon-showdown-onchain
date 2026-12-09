import { query, withTransaction } from '@battler/server-kit';

export interface CatalogListing {
  listingId: string;
  name: string;
  speciesId: string | null;
  image: string | null;
  attributes: { trait_type: string; value: string }[];
  priceLamports: number;
  stockTotal: number;
  stockRemaining: number;
  tcgRef: string | null;
  phygitalsUrl: string | null;
  magicEdenUrl: string | null;
  sortOrder: number;
}

interface DbRow {
  listing_id: string;
  name: string;
  species_id: string | null;
  image: string | null;
  attributes: { trait_type: string; value: string }[];
  price_lamports: string;
  stock_total: number;
  stock_remaining: number;
  tcg_ref: string | null;
  phygitals_url: string | null;
  magiceden_url: string | null;
  sort_order: number;
}

const toListing = (r: DbRow): CatalogListing => ({
  listingId: r.listing_id,
  name: r.name,
  speciesId: r.species_id,
  image: r.image,
  attributes: Array.isArray(r.attributes) ? r.attributes : [],
  priceLamports: Number(r.price_lamports),
  stockTotal: r.stock_total,
  stockRemaining: r.stock_remaining,
  tcgRef: r.tcg_ref,
  phygitalsUrl: r.phygitals_url,
  magicEdenUrl: r.magiceden_url,
  sortOrder: r.sort_order,
});

/** Trending Phygitals-style cards with limited devnet stock (mirrors real market). */
const SEED: Omit<CatalogListing, never>[] = [
  {
    listingId: 'trend-charizard-base',
    name: 'Charizard Holo (Base Set)',
    speciesId: 'charizard',
    image: 'https://images.pokemontcg.io/base1/4_hires.png',
    attributes: [
      { trait_type: 'Rarity', value: 'Holo Rare' },
      { trait_type: 'Set', value: 'Base Set' },
      { trait_type: 'Grade', value: '9' },
      { trait_type: 'Grading Company', value: 'PSA' },
    ],
    priceLamports: 150_000_000,
    stockTotal: 5,
    stockRemaining: 5,
    tcgRef: 'base1-4',
    phygitalsUrl: 'https://phygitals.com/marketplace',
    magicEdenUrl: 'https://magiceden.io/marketplace/phygitals',
    sortOrder: 1,
  },
  {
    listingId: 'trend-pikachu-illustrator',
    name: 'Pikachu Illustrator',
    speciesId: 'pikachu',
    image: 'https://images.pokemontcg.io/basep/1_hires.png',
    attributes: [
      { trait_type: 'Rarity', value: 'Promo' },
      { trait_type: 'Grade', value: '8' },
      { trait_type: 'Grading Company', value: 'PSA' },
    ],
    priceLamports: 250_000_000,
    stockTotal: 3,
    stockRemaining: 3,
    tcgRef: 'basep-1',
    phygitalsUrl: 'https://phygitals.com/marketplace',
    magicEdenUrl: 'https://magiceden.io/marketplace/phygitals',
    sortOrder: 2,
  },
  {
    listingId: 'trend-mewtwo-gx',
    name: 'Mewtwo GX (Shining Legends)',
    speciesId: 'mewtwo',
    image: 'https://images.pokemontcg.io/sm35/39_hires.png',
    attributes: [
      { trait_type: 'Rarity', value: 'Ultra Rare' },
      { trait_type: 'Set', value: 'Shining Legends' },
      { trait_type: 'Grade', value: '10' },
      { trait_type: 'Grading Company', value: 'PSA' },
    ],
    priceLamports: 80_000_000,
    stockTotal: 8,
    stockRemaining: 8,
    tcgRef: 'sm35-39',
    phygitalsUrl: 'https://phygitals.com/marketplace',
    magicEdenUrl: 'https://magiceden.io/marketplace/phygitals',
    sortOrder: 3,
  },
  {
    listingId: 'trend-blastoise-base',
    name: 'Blastoise Holo (Base Set)',
    speciesId: 'blastoise',
    image: 'https://images.pokemontcg.io/base1/2_hires.png',
    attributes: [
      { trait_type: 'Rarity', value: 'Holo Rare' },
      { trait_type: 'Set', value: 'Base Set' },
      { trait_type: 'Grade', value: '9' },
      { trait_type: 'Grading Company', value: 'PSA' },
    ],
    priceLamports: 120_000_000,
    stockTotal: 5,
    stockRemaining: 5,
    tcgRef: 'base1-2',
    phygitalsUrl: 'https://phygitals.com/marketplace',
    magicEdenUrl: 'https://magiceden.io/marketplace/phygitals',
    sortOrder: 4,
  },
  {
    listingId: 'trend-umbreon-gold',
    name: 'Umbreon Gold Star (POP Series 5)',
    speciesId: 'umbreon',
    image: 'https://images.pokemontcg.io/pop5/17_hires.png',
    attributes: [
      { trait_type: 'Rarity', value: 'Gold Star' },
      { trait_type: 'Grade', value: '9.5' },
      { trait_type: 'Grading Company', value: 'BGS' },
    ],
    priceLamports: 200_000_000,
    stockTotal: 4,
    stockRemaining: 4,
    tcgRef: 'pop5-17',
    phygitalsUrl: 'https://phygitals.com/marketplace',
    magicEdenUrl: 'https://magiceden.io/marketplace/phygitals',
    sortOrder: 5,
  },
  {
    listingId: 'trend-lugia-ex',
    name: 'Lugia EX (Silver Tempest)',
    speciesId: 'lugia',
    image: 'https://images.pokemontcg.io/sw12/186_hires.png',
    attributes: [
      { trait_type: 'Rarity', value: 'Special Illustration Rare' },
      { trait_type: 'Grade', value: '10' },
      { trait_type: 'Grading Company', value: 'PSA' },
    ],
    priceLamports: 95_000_000,
    stockTotal: 6,
    stockRemaining: 6,
    tcgRef: 'sw12-186',
    phygitalsUrl: 'https://phygitals.com/marketplace',
    magicEdenUrl: 'https://magiceden.io/marketplace/phygitals',
    sortOrder: 6,
  },
];

export async function ensureSeeded(): Promise<void> {
  const res = await query<{ c: string }>('SELECT COUNT(*)::text AS c FROM devnet_market_catalog');
  if (parseInt(res.rows[0]?.c ?? '0', 10) > 0) return;
  for (const item of SEED) {
    await query(
      `INSERT INTO devnet_market_catalog
         (listing_id, name, species_id, image, attributes, price_lamports, stock_total, stock_remaining, tcg_ref, phygitals_url, magiceden_url, sort_order)
       VALUES ($1,$2,$3,$4,$5::jsonb,$6,$7,$8,$9,$10,$11,$12)`,
      [
        item.listingId,
        item.name,
        item.speciesId,
        item.image,
        JSON.stringify(item.attributes),
        item.priceLamports,
        item.stockTotal,
        item.stockRemaining,
        item.tcgRef,
        item.phygitalsUrl,
        item.magicEdenUrl,
        item.sortOrder,
      ],
    );
  }
}

export async function listCatalog(): Promise<CatalogListing[]> {
  await ensureSeeded();
  const res = await query<DbRow>(
    'SELECT * FROM devnet_market_catalog ORDER BY sort_order, name',
  );
  return res.rows.map(toListing);
}

export async function getListing(listingId: string): Promise<CatalogListing | null> {
  await ensureSeeded();
  const res = await query<DbRow>('SELECT * FROM devnet_market_catalog WHERE listing_id = $1', [
    listingId,
  ]);
  return res.rows[0] ? toListing(res.rows[0]) : null;
}

/** Atomically decrement stock and record purchase. Returns null if out of stock. */
export async function recordPurchase(input: {
  listingId: string;
  buyerPubkey: string;
  assetId: string;
  txSignature: string;
  lamports: number;
}): Promise<CatalogListing | null> {
  return withTransaction(async (client) => {
    const dec = await client.query<DbRow>(
      `UPDATE devnet_market_catalog
       SET stock_remaining = stock_remaining - 1
       WHERE listing_id = $1 AND stock_remaining > 0
       RETURNING *`,
      [input.listingId],
    );
    if (!dec.rows[0]) return null;
    await client.query(
      `INSERT INTO devnet_market_purchases (listing_id, buyer_pubkey, asset_id, tx_signature, lamports)
       VALUES ($1,$2,$3,$4,$5)`,
      [input.listingId, input.buyerPubkey, input.assetId, input.txSignature, input.lamports],
    );
    return toListing(dec.rows[0]);
  });
}

export async function purchaseExists(signature: string): Promise<boolean> {
  const res = await query<{ c: string }>(
    'SELECT COUNT(*)::text AS c FROM devnet_market_purchases WHERE tx_signature = $1',
    [signature],
  );
  return parseInt(res.rows[0]?.c ?? '0', 10) > 0;
}

/* ------------------------------------------------------------------------- */
/* Player listings + sales log (devnet marketplace).                          */
/* A listed card sits in the vault until it sells (buyer pays the seller in   */
/* the same transaction the vault hands over the card) or the seller cancels. */
/* ------------------------------------------------------------------------- */

const MARKET_DDL = `
CREATE TABLE IF NOT EXISTS devnet_market_listings (
  id              BIGSERIAL PRIMARY KEY,
  asset_id        TEXT NOT NULL,
  seller_pubkey   TEXT NOT NULL,
  name            TEXT NOT NULL,
  image           TEXT,
  price_lamports  BIGINT NOT NULL CHECK (price_lamports > 0),
  status          TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','active','sold','cancelled')),
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_devnet_listing_open ON devnet_market_listings(asset_id) WHERE status IN ('pending','active');
CREATE INDEX IF NOT EXISTS idx_devnet_listing_status ON devnet_market_listings(status, price_lamports);
CREATE TABLE IF NOT EXISTS devnet_market_sales (
  id              BIGSERIAL PRIMARY KEY,
  kind            TEXT NOT NULL CHECK (kind IN ('print','player')),
  ref             TEXT NOT NULL,
  name            TEXT NOT NULL,
  image           TEXT,
  buyer_pubkey    TEXT NOT NULL,
  seller_pubkey   TEXT,
  asset_id        TEXT NOT NULL,
  tx_signature    TEXT NOT NULL UNIQUE,
  lamports        BIGINT NOT NULL,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_devnet_sales_recent ON devnet_market_sales(created_at DESC);`;

let marketTablesReady: Promise<void> | null = null;
/** Create the listing/sales tables on first use (also in db/schema.sql). */
function ensureMarketTables(): Promise<void> {
  marketTablesReady ??= query(MARKET_DDL).then(
    () => undefined,
    (e) => {
      marketTablesReady = null;
      throw e;
    },
  );
  return marketTablesReady;
}

export type ListingStatus = 'pending' | 'active' | 'sold' | 'cancelled';

export interface PlayerListing {
  id: string;
  assetId: string;
  seller: string;
  name: string;
  image: string | null;
  priceLamports: number;
  status: ListingStatus;
  createdAt: string;
}

interface ListingRow {
  id: string;
  asset_id: string;
  seller_pubkey: string;
  name: string;
  image: string | null;
  price_lamports: string;
  status: ListingStatus;
  created_at: Date;
}

const toPlayerListing = (r: ListingRow): PlayerListing => ({
  id: String(r.id),
  assetId: r.asset_id,
  seller: r.seller_pubkey,
  name: r.name,
  image: r.image,
  priceLamports: Number(r.price_lamports),
  status: r.status,
  createdAt: new Date(r.created_at).toISOString(),
});

/** New pending listing (replaces a stale pending one for the same card). Null if the card is already listed. */
export async function createListing(input: {
  assetId: string;
  seller: string;
  name: string;
  image: string | null;
  priceLamports: number;
}): Promise<PlayerListing | null> {
  await ensureMarketTables();
  return withTransaction(async (client) => {
    await client.query(`DELETE FROM devnet_market_listings WHERE asset_id = $1 AND status = 'pending'`, [input.assetId]);
    const res = await client.query<ListingRow>(
      `INSERT INTO devnet_market_listings (asset_id, seller_pubkey, name, image, price_lamports)
       VALUES ($1,$2,$3,$4,$5)
       ON CONFLICT DO NOTHING
       RETURNING *`,
      [input.assetId, input.seller, input.name, input.image, input.priceLamports],
    );
    return res.rows[0] ? toPlayerListing(res.rows[0]) : null;
  });
}

export async function getPlayerListing(id: string): Promise<PlayerListing | null> {
  if (!/^\d{1,18}$/.test(id)) return null;
  await ensureMarketTables();
  const res = await query<ListingRow>('SELECT * FROM devnet_market_listings WHERE id = $1', [id]);
  return res.rows[0] ? toPlayerListing(res.rows[0]) : null;
}

/** Active listings, cheapest first; `nameLike` narrows by card name (case-insensitive substring). */
export async function listActiveListings(nameLike?: string, limit = 60): Promise<PlayerListing[]> {
  await ensureMarketTables();
  const res = nameLike
    ? await query<ListingRow>(
        `SELECT * FROM devnet_market_listings WHERE status = 'active' AND name ILIKE $1 ORDER BY price_lamports, id LIMIT $2`,
        [`%${nameLike.replace(/[\\%_]/g, (c) => `\\${c}`)}%`, limit],
      )
    : await query<ListingRow>(
        `SELECT * FROM devnet_market_listings WHERE status = 'active' ORDER BY created_at DESC LIMIT $1`,
        [limit],
      );
  return res.rows.map(toPlayerListing);
}

export async function listSellerListings(seller: string): Promise<PlayerListing[]> {
  await ensureMarketTables();
  const res = await query<ListingRow>(
    `SELECT * FROM devnet_market_listings WHERE seller_pubkey = $1 AND status IN ('pending','active') ORDER BY created_at DESC`,
    [seller],
  );
  return res.rows.map(toPlayerListing);
}

/** Move a listing between states; only from `from`. Returns false if it wasn't in that state. */
export async function setListingStatus(id: string, from: ListingStatus, to: ListingStatus): Promise<boolean> {
  await ensureMarketTables();
  const res = await query(
    `UPDATE devnet_market_listings SET status = $3, updated_at = NOW() WHERE id = $1 AND status = $2`,
    [id, from, to],
  );
  return (res.rowCount ?? 0) > 0;
}

export interface MarketSale {
  kind: 'print' | 'player';
  ref: string;
  name: string;
  image: string | null;
  buyer: string;
  seller: string | null;
  assetId: string;
  signature: string;
  lamports: number;
  at?: string;
}

/** Record a sale once per signature; a player sale also closes its listing. False if already recorded. */
export async function recordSale(sale: MarketSale): Promise<boolean> {
  await ensureMarketTables();
  return withTransaction(async (client) => {
    const ins = await client.query(
      `INSERT INTO devnet_market_sales (kind, ref, name, image, buyer_pubkey, seller_pubkey, asset_id, tx_signature, lamports)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
       ON CONFLICT (tx_signature) DO NOTHING`,
      [sale.kind, sale.ref, sale.name, sale.image, sale.buyer, sale.seller, sale.assetId, sale.signature, sale.lamports],
    );
    if ((ins.rowCount ?? 0) === 0) return false;
    if (sale.kind === 'player') {
      await client.query(
        `UPDATE devnet_market_listings SET status = 'sold', updated_at = NOW() WHERE id = $1 AND status = 'active'`,
        [sale.ref],
      );
    }
    return true;
  });
}

export async function recentSales(limit = 20): Promise<MarketSale[]> {
  await ensureMarketTables();
  const res = await query<{
    kind: 'print' | 'player'; ref: string; name: string; image: string | null; buyer_pubkey: string;
    seller_pubkey: string | null; asset_id: string; tx_signature: string; lamports: string; created_at: Date;
  }>('SELECT * FROM devnet_market_sales ORDER BY created_at DESC LIMIT $1', [limit]);
  return res.rows.map((r) => ({
    kind: r.kind,
    ref: r.ref,
    name: r.name,
    image: r.image,
    buyer: r.buyer_pubkey,
    seller: r.seller_pubkey,
    assetId: r.asset_id,
    signature: r.tx_signature,
    lamports: Number(r.lamports),
    at: new Date(r.created_at).toISOString(),
  }));
}
