import { query } from '@battler/server-kit';

/** Wonder Trade queue row: a card deposited to escrow awaiting a random swap. */
export interface WonderTradeRow {
  id: string;
  pubkey: string;
  assetId: string;
  depositSig: string;
  status: 'queued' | 'matched' | 'refunded';
  matchedWith: string | null;
  receivedAssetId: string | null;
  swapSig: string | null;
}

interface Row {
  id: string;
  pubkey: string;
  asset_id: string;
  deposit_sig: string;
  status: 'queued' | 'matched' | 'refunded';
  matched_with: string | null;
  received_asset_id: string | null;
  swap_sig: string | null;
}
const map = (r: Row): WonderTradeRow => ({
  id: r.id,
  pubkey: r.pubkey,
  assetId: r.asset_id,
  depositSig: r.deposit_sig,
  status: r.status,
  matchedWith: r.matched_with,
  receivedAssetId: r.received_asset_id,
  swapSig: r.swap_sig,
});

/** Enqueue a verified deposit. Throws on a duplicate signature or a second queued entry. */
export async function enqueue(i: { id: string; pubkey: string; assetId: string; depositSig: string }): Promise<void> {
  await query(
    'INSERT INTO wonder_trades (id, pubkey, asset_id, deposit_sig) VALUES ($1, $2, $3, $4)',
    [i.id, i.pubkey, i.assetId, i.depositSig],
  );
}

/** The user's live entry (queued), or their most recent completed one. */
export async function activeFor(pubkey: string): Promise<WonderTradeRow | null> {
  const res = await query<Row>(
    `SELECT * FROM wonder_trades WHERE pubkey = $1 ORDER BY (status = 'queued') DESC, created_at DESC LIMIT 1`,
    [pubkey],
  );
  return res.rows[0] ? map(res.rows[0]) : null;
}

/** Oldest queued entry from any OTHER trainer (the swap partner). */
export async function oldestOtherQueued(pubkey: string): Promise<WonderTradeRow | null> {
  const res = await query<Row>(
    `SELECT * FROM wonder_trades WHERE status = 'queued' AND pubkey <> $1 ORDER BY created_at ASC LIMIT 1`,
    [pubkey],
  );
  return res.rows[0] ? map(res.rows[0]) : null;
}

export async function markMatched(i: { id: string; matchedWith: string; receivedAssetId: string; swapSig: string }): Promise<void> {
  await query(
    `UPDATE wonder_trades SET status = 'matched', matched_with = $2, received_asset_id = $3, swap_sig = $4 WHERE id = $1`,
    [i.id, i.matchedWith, i.receivedAssetId, i.swapSig],
  );
}

export async function markRefunded(id: string, refundSig: string | null): Promise<void> {
  await query(`UPDATE wonder_trades SET status = 'refunded', swap_sig = $2 WHERE id = $1`, [id, refundSig]);
}
