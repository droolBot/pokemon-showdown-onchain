import { NextResponse, type NextRequest } from 'next/server';
import { getRedis } from '@battler/server-kit';
import { isAllowedCardImage } from '@/lib/server/tcg';

export const runtime = 'nodejs';

// Cache small image bodies in Redis so the FIRST viewer pays the slow NFT
// gateway (1-3s) and everyone after gets ~50ms. Card art is immutable.
const BODY_CACHE_MAX = 600 * 1024; // 600KB
const BODY_CACHE_TTL = 60 * 60 * 24 * 21; // 21 days
const cacheKey = (u: string) => `imgbody:${u}`;

/**
 * GET /api/cardimg?u=<encoded card-image URL> — same-origin proxy for official
 * TCG card scans. The WebGL hero (CircularGallery) uploads these as textures;
 * serving them same-origin guarantees they're never CORS-tainted (which renders
 * a black card). Only official TCG image CDNs are allowed; cached aggressively.
 */
export async function GET(req: NextRequest) {
  const raw = new URL(req.url).searchParams.get('u');
  if (!raw || !isAllowedCardImage(raw)) {
    return NextResponse.json({ error: 'invalid image url' }, { status: 400 });
  }
  const imgHeaders = (contentType: string, hit: 'HIT' | 'MISS') => ({
    'Content-Type': contentType,
    // card art is immutable — cache hard at the edge and in the browser
    'Cache-Control': 'public, max-age=604800, s-maxage=2592000, immutable',
    'Access-Control-Allow-Origin': '*',
    'X-Img-Cache': hit,
  });

  // Redis-cached body (base64 + content type) — skips the slow NFT gateway.
  try {
    const hit = await getRedis().get(cacheKey(raw));
    if (hit) {
      const { t, b } = JSON.parse(hit) as { t: string; b: string };
      return new NextResponse(Buffer.from(b, 'base64'), { status: 200, headers: imgHeaders(t, 'HIT') });
    }
  } catch {
    /* redis optional */
  }

  try {
    const upstream = await fetch(raw, { cache: 'no-store' });
    if (!upstream.ok || !upstream.body) {
      return NextResponse.json({ error: 'upstream error' }, { status: 502 });
    }
    const contentType = upstream.headers.get('content-type') ?? 'image/png';
    if (!contentType.startsWith('image/')) {
      return NextResponse.json({ error: 'not an image' }, { status: 415 });
    }
    const body = Buffer.from(await upstream.arrayBuffer());
    if (body.byteLength <= BODY_CACHE_MAX) {
      getRedis()
        .set(cacheKey(raw), JSON.stringify({ t: contentType, b: body.toString('base64') }), 'EX', BODY_CACHE_TTL)
        .catch(() => {});
    }
    return new NextResponse(body, { status: 200, headers: imgHeaders(contentType, 'MISS') });
  } catch {
    return NextResponse.json({ error: 'fetch failed' }, { status: 502 });
  }
}
