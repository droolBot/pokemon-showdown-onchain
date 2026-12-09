import { NextResponse, type NextRequest } from 'next/server';
import { getLaunch } from '@/lib/launch/padStore';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type Ctx = { params: Promise<{ mint: string }> };

export async function GET(_req: NextRequest, { params }: Ctx) {
  const { mint } = await params;
  const row = await getLaunch(mint);
  if (!row?.imageB64 || !row.imageMime) {
    return NextResponse.json({ error: 'no image' }, { status: 404 });
  }
  const bytes = Buffer.from(row.imageB64, 'base64');
  return new NextResponse(bytes, {
    headers: {
      'content-type': row.imageMime,
      'cache-control': 'public, max-age=3600',
    },
  });
}
