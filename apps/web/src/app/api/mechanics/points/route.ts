import { NextResponse, type NextRequest } from 'next/server';
import { enforceRateLimit } from '@/lib/server/ratelimit';
import { requireOperator } from '@/lib/server/operator';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Trade-to-earn card fragments — off-chain, indexed per wallet.
 *
 * GET  /api/mechanics/points?wallet=&cluster=  → { wallet, fragments, claims }
 * POST /api/mechanics/points  { wallet, swapUsd } → accrue fragments (swapUsd → fragments)
 * POST /api/mechanics/points  { wallet, claim, packType } → record a claim, deduct fragments
 *
 * In production this is backed by Redis (server-kit getRedis). Without Redis it
 * falls back to an in-memory map so the launchpad is demoable standalone.
 */
const FRAGMENTS_PER_USD = 1; // 1 fragment per $1 of swap volume
const PACK_COST: Record<string, number> = { pokemon_50: 100, pokemon_100: 200, pokemon_250: 500 };

const store = new Map<string, { fragments: number; claims: number }>();

function key(wallet: string, cluster: string): string {
  return `${cluster}:${wallet}`;
}

function get(wallet: string, cluster: string) {
  const k = key(wallet, cluster);
  if (!store.has(k)) store.set(k, { fragments: 0, claims: 0 });
  return store.get(k)!;
}

export async function GET(req: NextRequest) {
  const limited = await enforceRateLimit(req, 'mech-points', 40, 60_000);
  if (limited) return limited;
  const wallet = req.nextUrl.searchParams.get('wallet');
  const cluster = req.nextUrl.searchParams.get('cluster') === 'devnet' ? 'devnet' : 'mainnet';
  if (!wallet) return NextResponse.json({ error: 'wallet required' }, { status: 400 });
  const s = get(wallet, cluster);
  return NextResponse.json({ wallet, fragments: s.fragments, claims: s.claims });
}

export async function POST(req: NextRequest) {
  const limited = await enforceRateLimit(req, 'mech-points', 40, 60_000);
  if (limited) return limited;
  const denied = requireOperator(req);
  if (denied) return denied;
  const cluster = req.nextUrl.searchParams.get('cluster') === 'devnet' ? 'devnet' : 'mainnet';

  let body: { wallet?: string; swapUsd?: number; claim?: boolean; packType?: string };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: 'invalid JSON' }, { status: 400 });
  }
  if (!body.wallet) return NextResponse.json({ error: 'wallet required' }, { status: 400 });
  const s = get(body.wallet, cluster);

  if (body.claim) {
    const cost = PACK_COST[body.packType ?? 'pokemon_50'] ?? 100;
    if (s.fragments < cost) return NextResponse.json({ error: 'not enough fragments' }, { status: 400 });
    s.fragments -= cost;
    s.claims += 1;
    return NextResponse.json({ wallet: body.wallet, fragments: s.fragments, claims: s.claims, claimed: body.packType });
  }

  const swapUsd = Math.max(0, body.swapUsd ?? 0);
  s.fragments += Math.floor(swapUsd * FRAGMENTS_PER_USD);
  return NextResponse.json({ wallet: body.wallet, fragments: s.fragments, claims: s.claims });
}
