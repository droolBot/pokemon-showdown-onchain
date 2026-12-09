import { NextResponse, type NextRequest } from 'next/server';
import { enforceRateLimit } from '@/lib/server/ratelimit';
import { requireOperator } from '@/lib/server/operator';
import { CollectorCryptServerClient } from '@/lib/gacha/collectorcrypt';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * POST /api/gacha/open-pack — proxy Collector Crypt `/api/openPack` (server VRF
 * roll → real NFT transfer to the player). Server holds the `x-api-key`.
 */
export async function POST(req: NextRequest) {
  const limited = await enforceRateLimit(req, 'gacha-open', 10, 60_000);
  if (limited) return limited;
  const denied = requireOperator(req);
  if (denied) return denied;

  const apiKey = process.env.COLLECTORCRYPT_API_KEY;
  if (!apiKey) {
    return NextResponse.json({ error: 'Collector Crypt API key not configured (COLLECTORCRYPT_API_KEY)' }, { status: 503 });
  }
  const cluster = (process.env.COLLECTORCRYPT_CLUSTER === 'devnet' ? 'devnet' : 'mainnet') as 'devnet' | 'mainnet';

  let body: { memo?: string };
  try {
    body = (await req.json()) as { memo?: string };
  } catch {
    return NextResponse.json({ error: 'invalid JSON' }, { status: 400 });
  }
  if (!body.memo) return NextResponse.json({ error: 'memo required' }, { status: 400 });

  const client = new CollectorCryptServerClient(apiKey, cluster);
  try {
    const res = await client.openPack(body.memo);
    return NextResponse.json(res);
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : 'openPack failed' }, { status: 502 });
  }
}
