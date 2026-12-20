import { query } from '@battler/server-kit';

/** One thing a trainer did. `sig` is the transaction to open on Solscan. */
export interface ActivityEvent {
  kind: 'won' | 'lost' | 'tie' | 'bought' | 'sold' | 'traded';
  at: string;
  sig: string | null;
  /** the card bought or sold, or the card sent in a Wonder Trade */
  name: string | null;
  image: string | null;
  /** battles: the opponent; market: the other side (null for a house print) */
  other: string | null;
  otherName: string | null;
  /** the SOL stake or price, in lamports */
  lamports: number | null;
  /** the card at stake, or the card received in a Wonder Trade */
  card: string | null;
}

export interface BattleRecord {
  won: number;
  lost: number;
  tied: number;
}

type Row = Omit<ActivityEvent, 'lamports' | 'otherName' | 'at'> & { lamports: string | null; other_name: string | null; at: Date };

const BATTLES = `
  SELECT CASE WHEN m.winner_pubkey IS NULL THEN 'tie' WHEN m.winner_pubkey = $1 THEN 'won' ELSE 'lost' END AS kind,
         COALESCE(m.completed_at, m.created_at) AS at, NULL AS sig, NULL AS name, NULL AS image,
         o.pubkey AS other, o.username AS other_name,
         CASE WHEN m.wager_type = 'crypto' THEN m.wager_amount END AS lamports, a.card_name AS card
  FROM matches m
  JOIN users o ON o.pubkey = CASE WHEN m.p1_pubkey = $1 THEN m.p2_pubkey ELSE m.p1_pubkey END
  LEFT JOIN assets a ON m.wager_type = 'card' AND a.asset_id = m.wager_asset_id
  WHERE m.status = 'complete' AND $1 IN (m.p1_pubkey, m.p2_pubkey)
  ORDER BY at DESC LIMIT $2`;

const SALES = `
  SELECT CASE WHEN s.buyer_pubkey = $1 THEN 'bought' ELSE 'sold' END AS kind, s.created_at AS at, s.tx_signature AS sig,
         s.name, s.image, o.pubkey AS other, o.username AS other_name, s.lamports, NULL AS card
  FROM devnet_market_sales s
  LEFT JOIN users o ON o.pubkey = CASE WHEN s.buyer_pubkey = $1 THEN s.seller_pubkey ELSE s.buyer_pubkey END
  WHERE $1 IN (s.buyer_pubkey, s.seller_pubkey)
  ORDER BY s.created_at DESC LIMIT $2`;

const VAULT_BUYS = `
  SELECT 'bought' AS kind, p.created_at AS at, p.tx_signature AS sig, c.name, c.image,
         NULL AS other, NULL AS other_name, p.lamports, NULL AS card
  FROM devnet_market_purchases p JOIN devnet_market_catalog c ON c.listing_id = p.listing_id
  WHERE p.buyer_pubkey = $1
  ORDER BY p.created_at DESC LIMIT $2`;

const TRADES = `
  SELECT 'traded' AS kind, w.created_at AS at, w.swap_sig AS sig, sent.card_name AS name, NULL AS image,
         NULL AS other, NULL AS other_name, NULL AS lamports, got.card_name AS card
  FROM wonder_trades w
  LEFT JOIN assets sent ON sent.asset_id = w.asset_id
  LEFT JOIN assets got ON got.asset_id = w.received_asset_id
  WHERE w.pubkey = $1 AND w.status = 'matched'
  ORDER BY w.created_at DESC LIMIT $2`;

const RECORD = `
  SELECT count(*) FILTER (WHERE winner_pubkey = $1)::int AS won,
         count(*) FILTER (WHERE winner_pubkey <> $1)::int AS lost,
         count(*) FILTER (WHERE winner_pubkey IS NULL)::int AS tied
  FROM matches WHERE status = 'complete' AND $1 IN (p1_pubkey, p2_pubkey)`;

/** A trainer's battle record and latest battles, market buys and sales, and Wonder Trades, newest first. */
export async function forUser(pubkey: string, limit = 8): Promise<{ record: BattleRecord; events: ActivityEvent[] }> {
  // ponytail: one query per table, each allowed to fail — a database made before a table existed just lacks that history
  const rows = await Promise.all(
    [BATTLES, SALES, VAULT_BUYS, TRADES].map((sql) => query<Row>(sql, [pubkey, limit]).then((r) => r.rows, () => [])),
  );
  const record = await query<BattleRecord>(RECORD, [pubkey]).then((r) => r.rows[0]!, () => ({ won: 0, lost: 0, tied: 0 }));
  const events = rows
    .flat()
    .sort((a, b) => b.at.getTime() - a.at.getTime())
    .slice(0, limit)
    .map(({ other_name, lamports, at, ...e }) => ({ ...e, at: at.toISOString(), otherName: other_name, lamports: lamports == null ? null : Number(lamports) }));
  return { record, events };
}
