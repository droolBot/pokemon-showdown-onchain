import { timingSafeEqual } from 'node:crypto';
import { NextResponse, type NextRequest } from 'next/server';

/**
 * Operator-only gate for treasury / revenue / gacha mutations (they spend the
 * treasury's buying power or the server's Collector Crypt key). Requires the
 * `x-launchpad-admin-secret` header to equal LAUNCHPAD_ADMIN_SECRET; with no
 * secret configured these actions are simply disabled. Returns a 403 response
 * to send, or null when allowed.
 */
export function requireOperator(req: NextRequest): NextResponse | null {
  const expected = Buffer.from(process.env.LAUNCHPAD_ADMIN_SECRET?.trim() ?? '');
  const got = Buffer.from(req.headers.get('x-launchpad-admin-secret')?.trim() ?? '');
  const ok = expected.length > 0 && got.length === expected.length && timingSafeEqual(got, expected);
  return ok ? null : NextResponse.json({ error: 'operator_only' }, { status: 403 });
}
