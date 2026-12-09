import { NextResponse, type NextRequest } from 'next/server';
import { enforceRateLimit } from '@/lib/server/ratelimit';
import { requireOperator } from '@/lib/server/operator';
import {
  getRevenueState,
  accrueRevenueStore,
  setRevenueConfigStore,
} from '@/lib/server/revenueStore';
import { REVENUE_STREAMS, type RevenueStreamId, type RevenueConfig } from '@/lib/launch/revenue';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const VALID = new Set<RevenueStreamId>(REVENUE_STREAMS.map((s) => s.id));

/**
 * GET  /api/launch/revenue?cluster= — live per-stream accrual + totals + config.
 * POST /api/launch/revenue?cluster=
 *   { action: 'accrue', stream, amountUsd }  — accrue revenue into a stream
 *   { action: 'config',  config: Partial<RevenueConfig> } — toggle/tune streams
 */
export async function GET(req: NextRequest) {
  const limited = await enforceRateLimit(req, 'revenue-state', 60, 60_000);
  if (limited) return limited;
  const cluster = req.nextUrl.searchParams.get('cluster') === 'devnet' ? 'devnet' : 'mainnet-beta';
  return NextResponse.json(getRevenueState(cluster));
}

export async function POST(req: NextRequest) {
  const limited = await enforceRateLimit(req, 'revenue-accrue', 60, 60_000);
  if (limited) return limited;
  const denied = requireOperator(req);
  if (denied) return denied;
  const cluster = req.nextUrl.searchParams.get('cluster') === 'devnet' ? 'devnet' : 'mainnet-beta';

  let body: { action?: string; stream?: string; amountUsd?: number; config?: Partial<RevenueConfig> };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: 'invalid JSON' }, { status: 400 });
  }

  if (body.action === 'config') {
    if (!body.config) return NextResponse.json({ error: 'config required' }, { status: 400 });
    return NextResponse.json(setRevenueConfigStore(cluster, body.config));
  }

  if (body.action === 'accrue') {
    if (!body.stream || !VALID.has(body.stream as RevenueStreamId)) {
      return NextResponse.json({ error: 'valid stream required' }, { status: 400 });
    }
    const amount = Number(body.amountUsd);
    if (!Number.isFinite(amount) || amount <= 0) {
      return NextResponse.json({ error: 'amountUsd must be > 0' }, { status: 400 });
    }
    return NextResponse.json(accrueRevenueStore(cluster, body.stream as RevenueStreamId, amount));
  }

  return NextResponse.json({ error: 'action=accrue|config required' }, { status: 400 });
}
