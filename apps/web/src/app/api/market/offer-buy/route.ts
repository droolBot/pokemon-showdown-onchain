import { NextResponse, type NextRequest } from 'next/server';
import { PublicKey } from '@solana/web3.js';
import { requireAuth } from '@/lib/server/session';
import { enforceRateLimit } from '@/lib/server/ratelimit';
import { invalidateOwnerAssets } from '@/lib/server/assetsCache';
import { assertDevnetMode, buildOfferBuy, errorResponse, settleOfferBuy } from '@/lib/server/cardMarket';

export const runtime = 'nodejs';

/**
 * POST /api/market/offer-buy
 *   { kind, ref }                       → the atomic buy transaction (vault pre-signed)
 *   { kind, ref, signature, assetId }   → verify it landed, log the sale
 */
export async function POST(req: NextRequest) {
  const auth = requireAuth(req);
  if (auth instanceof NextResponse) return auth;
  const limited = await enforceRateLimit(req, 'market-offer-buy', 30, 60_000);
  if (limited) return limited;

  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  const kind = body?.kind === 'print' || body?.kind === 'player' ? body.kind : null;
  const ref = typeof body?.ref === 'string' ? body.ref.trim().slice(0, 60) : '';
  if (!kind || !ref) return NextResponse.json({ error: 'kind and ref are required' }, { status: 400 });

  try {
    await assertDevnetMode();
    if (typeof body?.signature === 'string') {
      const assetId = typeof body.assetId === 'string' ? body.assetId.trim() : '';
      if (!assetId) return NextResponse.json({ error: 'assetId is required' }, { status: 400 });
      const done = await settleOfferBuy({ kind, ref, buyer: auth.pubkey, signature: body.signature.trim(), assetId });
      await invalidateOwnerAssets(auth.pubkey);
      return NextResponse.json(done);
    }
    const built = await buildOfferBuy(kind, ref, new PublicKey(auth.pubkey));
    const tx = built.tx.serialize({ requireAllSignatures: false, verifySignatures: false });
    return NextResponse.json({ txBase64: Buffer.from(tx).toString('base64'), assetId: built.assetId, offer: built.offer });
  } catch (e) {
    const { body: err, status } = errorResponse(e);
    return NextResponse.json(err, { status });
  }
}
