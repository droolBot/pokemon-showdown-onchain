import { NextResponse, type NextRequest } from 'next/server';
import { enforceRateLimit } from '@/lib/server/ratelimit';
import { CollectorCryptServerClient } from '@/lib/gacha/collectorcrypt';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** GET /api/gacha/machines — live per-tier odds per Collector Crypt gacha machine. */
export async function GET(req: NextRequest) {
  const limited = await enforceRateLimit(req, 'gacha-machines', 20, 60_000);
  if (limited) return limited;

  const apiKey = process.env.COLLECTORCRYPT_API_KEY;
  if (!apiKey) {
    return NextResponse.json({ machines: [] });
  }
  const cluster = (process.env.COLLECTORCRYPT_CLUSTER === 'devnet' ? 'devnet' : 'mainnet') as 'devnet' | 'mainnet';

  const client = new CollectorCryptServerClient(apiKey, cluster);
  try {
    const res = await client.getMachines();
    return NextResponse.json({ machines: res });
  } catch {
    return NextResponse.json({ machines: [] });
  }
}
