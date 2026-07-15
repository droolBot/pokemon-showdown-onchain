import { NextResponse, type NextRequest } from 'next/server';
import { users } from '@battler/repositories';
import { requireAuth } from '@/lib/server/session';
import { enforceRateLimit } from '@/lib/server/ratelimit';

export const runtime = 'nodejs';

/**
 * GET /api/users/search?q=<name> — find trainers by username so a battle
 * opponent can be picked WITHOUT pasting a base58 address. Excludes self.
 * With an empty q, returns the browsable trainer roster (best rating first).
 * GET /api/users/search?pk=<pubkey> — resolve one trainer for display (VS panel).
 */
export async function GET(req: NextRequest) {
  const auth = requireAuth(req);
  if (auth instanceof NextResponse) return auth;
  const limited = await enforceRateLimit(req, 'user-search', 90, 60_000);
  if (limited) return limited;

  const params = new URL(req.url).searchParams;
  const pk = params.get('pk');
  if (pk) {
    return NextResponse.json({ users: await users.getPublicUsers([pk]) });
  }
  const q = (params.get('q') ?? '').trim();
  const found = q ? await users.searchByUsername(q, 8) : await users.listUsers(50);
  return NextResponse.json({ users: found.filter((u) => u.pubkey !== auth.pubkey) });
}
