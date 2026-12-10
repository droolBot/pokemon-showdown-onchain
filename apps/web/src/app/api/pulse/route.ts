import { NextResponse, type NextRequest } from 'next/server';
import { query } from '@battler/server-kit';
import { enforceRateLimit } from '@/lib/server/ratelimit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * GET /api/pulse — public counts for the landing's live strip. Aggregates only,
 * no wallets: cards in the devnet vault, open player listings, finished battles,
 * trainers, and the latest market sale (card name + price + time). Cached 60s.
 */
export type Pulse = {
  vault: number;
  listings: number;
  battles: number;
  trainers: number;
  lastSale: { name: string; lamports: number; at: string } | null;
};

let cached: { at: number; body: Pulse } | null = null;

// ponytail: a missing table (fresh DB, tables made on first use) just reads as 0
const count = (sql: string) =>
  query<{ n: string }>(sql)
    .then((r) => Number(r.rows[0]?.n ?? 0))
    .catch(() => 0);

async function readPulse(): Promise<Pulse> {
  const [vault, listings, battles, trainers, sale] = await Promise.all([
    count('SELECT COALESCE(SUM(stock_remaining), 0) AS n FROM devnet_market_catalog'),
    count(`SELECT COUNT(*) AS n FROM devnet_market_listings WHERE status = 'active'`),
    count(`SELECT COUNT(*) AS n FROM matches WHERE status = 'complete'`),
    count('SELECT COUNT(*) AS n FROM users'),
    query<{ name: string; lamports: string; created_at: Date }>(
      'SELECT name, lamports, created_at FROM devnet_market_sales ORDER BY created_at DESC LIMIT 1',
    )
      .then((r) => r.rows[0] ?? null)
      .catch(() => null),
  ]);
  return {
    vault,
    listings,
    battles,
    trainers,
    lastSale: sale && { name: sale.name, lamports: Number(sale.lamports), at: new Date(sale.created_at).toISOString() },
  };
}

export async function GET(req: NextRequest) {
  const limited = await enforceRateLimit(req, 'pulse', 60, 60_000);
  if (limited) return limited;
  if (!cached || Date.now() - cached.at > 60_000) cached = { at: Date.now(), body: await readPulse() };
  return NextResponse.json(cached.body);
}
