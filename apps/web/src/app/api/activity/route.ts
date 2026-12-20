import { NextResponse, type NextRequest } from 'next/server';
import { activity } from '@battler/repositories';
import { requireAuth } from '@/lib/server/session';

export const runtime = 'nodejs';

/** GET /api/activity — the signed-in trainer's battle record and latest battles, market buys and sales, and Wonder Trades. */
export async function GET(req: NextRequest) {
  const auth = requireAuth(req);
  if (auth instanceof NextResponse) return auth;
  return NextResponse.json(await activity.forUser(auth.pubkey));
}
