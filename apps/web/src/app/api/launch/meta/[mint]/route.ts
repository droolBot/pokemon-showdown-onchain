import { NextResponse, type NextRequest } from 'next/server';
import { getLaunch } from '@/lib/launch/padStore';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type Ctx = { params: Promise<{ mint: string }> };

/** Metaplex-style metadata JSON stored for a launch. */
export async function GET(_req: NextRequest, { params }: Ctx) {
  const { mint } = await params;
  const row = await getLaunch(mint);
  if (!row) return NextResponse.json({ error: 'not found' }, { status: 404 });
  return NextResponse.json({
    name: row.name,
    symbol: row.symbol,
    description: row.description,
    image: row.image,
    external_url: row.website ?? '',
    extensions: {
      website: row.website ?? '',
      twitter: row.twitter ?? '',
      telegram: row.telegram ?? '',
    },
  });
}
