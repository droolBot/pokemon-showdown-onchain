import { NextResponse, type NextRequest } from 'next/server';
import { randomBytes } from 'node:crypto';
import { buildSiwsMessage, getRedis, loadServerConfig, siwsDomainFor, siwsUriFor } from '@battler/server-kit';
import { enforceRateLimit } from '@/lib/server/ratelimit';
import { isValidPubkey } from '@/lib/server/sanitize';

export const runtime = 'nodejs';

/** GET /api/auth/nonce?pubkey=X&domain=<page host> — issue a single-use SIWS nonce (5min TTL). */
export async function GET(req: NextRequest) {
  const limited = await enforceRateLimit(req, 'auth', 10, 60_000);
  if (limited) return limited;

  const pubkey = req.nextUrl.searchParams.get('pubkey');
  if (!isValidPubkey(pubkey)) {
    return NextResponse.json({ error: 'invalid pubkey' }, { status: 400 });
  }

  const cfg = loadServerConfig();
  // SIWS spec: nonce = 8+ ALPHA/DIGIT. A UUID has hyphens, which Phantom rejects
  // as "invalid formatting".
  const nonce = randomBytes(16).toString('hex');
  try {
    await getRedis().set(`siws:nonce:${pubkey}`, nonce, 'EX', 300);
  } catch {
    return NextResponse.json({ error: 'auth_store_unavailable' }, { status: 503 });
  }

  // The browser's own host (allow-listed) — wallets reject any other domain.
  const domain = siwsDomainFor(cfg.siws.domains, req.nextUrl.searchParams.get('domain'));
  const message = buildSiwsMessage({
    domain,
    address: pubkey,
    statement: cfg.siws.statement,
    uri: siwsUriFor(domain),
    version: cfg.siws.version,
    chainId: cfg.siws.chainId,
    nonce,
    issuedAt: new Date().toISOString(),
  });

  return NextResponse.json({ nonce, message });
}
