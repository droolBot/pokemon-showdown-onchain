import { NextResponse, type NextRequest } from 'next/server';
import sharp from 'sharp';
import { getRedis } from '@battler/server-kit';
import { fighterArt } from '@/lib/server/fighterArt';
import { isAllowedCardImage } from '@/lib/server/tcg';
import { sniffRasterImage } from '@/lib/server/imageSniff';

export const runtime = 'nodejs';

// Cache small image bodies in Redis so the FIRST viewer pays the slow NFT
// gateway (1-3s) and everyone after gets ~50ms. Card art is immutable.
const BODY_CACHE_MAX = 600 * 1024; // 600KB
const BODY_CACHE_TTL = 60 * 60 * 24 * 21; // 21 days
// NFT scans are 1-2MB PNGs but render at <=400px — resize to webp (~60KB)
// unless the caller asks for the original with raw=1.
const RESIZE_WIDTH = 480;
// 720 for the big landing card; anything else falls back to 480.
const WIDTHS = new Set([480, 720]);
const cacheKey = (u: string, raw: boolean, w: number) => `imgbody:${raw ? 'raw:' : `w${w}:`}${u}`;

/**
 * GET /api/cardimg?u=<encoded card-image URL> — same-origin proxy for official
 * TCG card scans. The WebGL hero (CircularGallery) uploads these as textures;
 * serving them same-origin guarantees they're never CORS-tainted (which renders
 * a black card). Only official TCG image CDNs are allowed; cached aggressively.
 *
 * GET /api/cardimg?fighter=<species id>: the picture of the Pokémon a card turns into.
 */
export async function GET(req: NextRequest) {
  const sp = new URL(req.url).searchParams;
  const fighter = sp.get('fighter');
  const raw = fighter ? fighterArt(fighter) : sp.get('u');
  const wantRaw = sp.get('raw') === '1';
  const askedW = Number(sp.get('w'));
  const width = WIDTHS.has(askedW) ? askedW : RESIZE_WIDTH;
  if (!raw || (!fighter && !isAllowedCardImage(raw))) {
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
    const hit = await getRedis().get(cacheKey(raw, wantRaw, width));
    if (hit) {
      const { b } = JSON.parse(hit) as { b: string };
      // re-sniff: entries cached before this check could hold an SVG under any label
      const t = sniffRasterImage(Buffer.from(b.slice(0, 32), 'base64'));
      if (t) return new NextResponse(Buffer.from(b, 'base64'), { status: 200, headers: imgHeaders(t, 'HIT') });
    }
  } catch {
    /* redis optional */
  }

  try {
    const upstream = await fetch(raw, { cache: 'no-store' });
    if (!upstream.ok || !upstream.body) {
      return NextResponse.json({ error: 'upstream error' }, { status: 502 });
    }
    // Arweave/Irys bodies are user-uploaded — refuse huge files before buffering.
    if (Number(upstream.headers.get('content-length') ?? 0) > 15 * 1024 * 1024) {
      return NextResponse.json({ error: 'image too large' }, { status: 413 });
    }
    let body = Buffer.from(await upstream.arrayBuffer());
    // Arweave/Irys are open uploads: trust the bytes, not the Content-Type. Only
    // raster art passes — an SVG served from our origin could run script, and
    // exotic formats never reach sharp's decoders.
    const sniffed = sniffRasterImage(body);
    if (!sniffed) {
      return NextResponse.json({ error: 'not a supported image' }, { status: 415 });
    }
    let contentType: string = sniffed;
    if (!wantRaw && sniffed !== 'image/gif') {
      try {
        const art = fighter ? sharp(body).trim() : sharp(body); // fighters come with wide empty margins
        body = await art.resize({ width, withoutEnlargement: true }).webp({ quality: 82 }).toBuffer();
        contentType = 'image/webp';
      } catch {
        /* undecodable — serve the original bytes */
      }
    }
    if (body.byteLength <= BODY_CACHE_MAX) {
      getRedis()
        .set(cacheKey(raw, wantRaw, width), JSON.stringify({ t: contentType, b: body.toString('base64') }), 'EX', BODY_CACHE_TTL)
        .catch(() => {});
    }
    return new NextResponse(body, { status: 200, headers: imgHeaders(contentType, 'MISS') });
  } catch {
    return NextResponse.json({ error: 'fetch failed' }, { status: 502 });
  }
}
