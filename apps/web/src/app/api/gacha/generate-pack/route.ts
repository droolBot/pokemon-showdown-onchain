import { NextResponse, type NextRequest } from 'next/server';
import { enforceRateLimit } from '@/lib/server/ratelimit';
import { requireOperator } from '@/lib/server/operator';
import { CollectorCryptServerClient, type PackType } from '@/lib/gacha/collectorcrypt';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * POST /api/gacha/generate-pack — same-origin proxy to Collector Crypt's
 * `/api/generatePack`. The `x-api-key` is held server-side (COLLECTORCRYPT_API_KEY
 * + COLLECTORCRYPT_CLUSTER) and NEVER reaches the browser. Returns the
 * partially-signed USDC transfer tx + a `memo` id the browser uses to open the pack.
 */
export async function POST(req: NextRequest) {
  const limited = await enforceRateLimit(req, 'gacha-generate', 10, 60_000);
  if (limited) return limited;
  const denied = requireOperator(req);
  if (denied) return denied;

  const apiKey = process.env.COLLECTORCRYPT_API_KEY;
  if (!apiKey) {
    return NextResponse.json({ error: 'Collector Crypt API key not configured (COLLECTORCRYPT_API_KEY)' }, { status: 503 });
  }
  const cluster = (process.env.COLLECTORCRYPT_CLUSTER === 'devnet' ? 'devnet' : 'mainnet') as 'devnet' | 'mainnet';

  let body: { playerAddress?: string; packType?: PackType };
  try {
    body = (await req.json()) as { playerAddress?: string; packType?: PackType };
  } catch {
    return NextResponse.json({ error: 'invalid JSON' }, { status: 400 });
  }
  if (!body.playerAddress || !body.packType) {
    return NextResponse.json({ error: 'playerAddress and packType required' }, { status: 400 });
  }

  const client = new CollectorCryptServerClient(apiKey, cluster);
  try {
    const res = await client.generatePack(body.playerAddress, body.packType);
    return NextResponse.json(res);
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : 'generatePack failed' }, { status: 502 });
  }
}
