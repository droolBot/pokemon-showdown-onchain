import { NextResponse, type NextRequest } from 'next/server';
import { requireAuth } from '@/lib/server/session';
import { enforceRateLimit } from '@/lib/server/ratelimit';
import { invalidateOwnerAssets } from '@/lib/server/assetsCache';
import { activateListing, assertDevnetMode, buildListTx, cancelListing, errorResponse, myListings } from '@/lib/server/cardMarket';
import { LAMPORTS } from '@/lib/market/devnetOffers';

export const runtime = 'nodejs';

const respond = (e: unknown) => {
  const { body, status } = errorResponse(e);
  return NextResponse.json(body, { status });
};

/** GET /api/market/listings — your open listings. */
export async function GET(req: NextRequest) {
  const auth = requireAuth(req);
  if (auth instanceof NextResponse) return auth;
  try {
    return NextResponse.json({ listings: await myListings(auth.pubkey) });
  } catch (e) {
    return respond(e);
  }
}

/**
 * POST /api/market/listings
 *   { action: 'list', assetId, priceSol } → unsigned tx moving the card into the vault
 *   { action: 'activate', id }            → listing goes live once the vault holds it
 *   { action: 'cancel', id }              → vault returns the card
 */
export async function POST(req: NextRequest) {
  const auth = requireAuth(req);
  if (auth instanceof NextResponse) return auth;
  const limited = await enforceRateLimit(req, 'market-listings', 30, 60_000);
  if (limited) return limited;

  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  const id = typeof body?.id === 'string' ? body.id.trim() : '';
  try {
    await assertDevnetMode();
    switch (body?.action) {
      case 'list': {
        const assetId = typeof body.assetId === 'string' ? body.assetId.trim() : '';
        const priceSol = typeof body.priceSol === 'number' ? body.priceSol : Number(body.priceSol);
        if (!assetId || !Number.isFinite(priceSol)) return NextResponse.json({ error: 'assetId and priceSol are required' }, { status: 400 });
        const { listing, tx } = await buildListTx(assetId, auth.pubkey, Math.round(priceSol * LAMPORTS));
        const raw = tx.serialize({ requireAllSignatures: false, verifySignatures: false });
        return NextResponse.json({ listing, txBase64: Buffer.from(raw).toString('base64') });
      }
      case 'activate': {
        const listing = await activateListing(id, auth.pubkey);
        await invalidateOwnerAssets(auth.pubkey);
        return NextResponse.json({ listing });
      }
      case 'cancel': {
        const out = await cancelListing(id, auth.pubkey);
        await invalidateOwnerAssets(auth.pubkey);
        return NextResponse.json(out);
      }
      default:
        return NextResponse.json({ error: 'unknown action' }, { status: 400 });
    }
  } catch (e) {
    return respond(e);
  }
}
