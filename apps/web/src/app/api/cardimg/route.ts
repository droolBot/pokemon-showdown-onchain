import { NextResponse, type NextRequest } from 'next/server';
import sharp from 'sharp';
import { getRedis } from '@battler/server-kit';
import { isAllowedCardImage } from '@/lib/server/tcg';

export const runtime = 'nodejs';

// Cache small image bodies in Redis so the FIRST viewer pays the slow NFT
// gateway (1-3s) and everyone after gets ~50ms. Card art is immutable.
const BODY_CACHE_MAX = 600 * 1024; // 600KB
const BODY_CACHE_TTL = 60 * 60 * 24 * 21; // 21 days
// NFT scans are 1-2MB PNGs but render at <=400px — resize to webp (~60KB)
// unless the caller asks for the original with raw=1.
const RESIZE_WIDTH = 480;
const cacheKey = (u: string, raw: boolean) => `imgbody:${raw ? 'raw:' : `w${RESIZE_WIDTH}:`}${u}`;

/**
 * GET /api/cardimg?u=<encoded card-image URL> — same-origin proxy for official
 * TCG card scans. The WebGL hero (CircularGallery) uploads these as textures;
 * serving them same-origin guarantees they're never CORS-tainted (which renders
 * a black card). Only official TCG image CDNs are allowed; cached aggressively.
 */
export async function GET(req: NextRequest) {
  const sp = new URL(req.url).searchParams;
  const raw = sp.get('u');
  const wantRaw = sp.get('raw') === '1';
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
    const hit = await getRedis().get(cacheKey(raw, wantRaw));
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
    let contentType = upstream.headers.get('content-type') ?? 'image/png';
    if (!contentType.startsWith('image/')) {
      return NextResponse.json({ error: 'not an image' }, { status: 415 });
    }
    // Arweave/Irys bodies are user-uploaded — refuse huge files before buffering.
    if (Number(upstream.headers.get('content-length') ?? 0) > 15 * 1024 * 1024) {
      return NextResponse.json({ error: 'image too large' }, { status: 413 });
    }
    let body = Buffer.from(await upstream.arrayBuffer());
    if (!wantRaw && !contentType.includes('gif')) {
      try {
        body = await sharp(body).resize({ width: RESIZE_WIDTH, withoutEnlargement: true }).webp({ quality: 82 }).toBuffer();
        contentType = 'image/webp';
      } catch {
        /* undecodable — serve the original bytes */
      }
    }
    if (body.byteLength <= BODY_CACHE_MAX) {
      getRedis()
        .set(cacheKey(raw, wantRaw), JSON.stringify({ t: contentType, b: body.toString('base64') }), 'EX', BODY_CACHE_TTL)
        .catch(() => {});
    }
    return new NextResponse(body, { status: 200, headers: imgHeaders(contentType, 'MISS') });
  } catch {
    return NextResponse.json({ error: 'fetch failed' }, { status: 502 });
  }
}
