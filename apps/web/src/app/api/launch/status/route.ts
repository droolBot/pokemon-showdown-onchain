import { NextResponse } from 'next/server';
import { curveConstants, sv151UsdPrice } from '@/lib/launch/readMarkets';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** GET /api/launch/status — public launch configuration. No secrets. */
export async function GET() {
  const curve = curveConstants();
  const sv151Usd = await sv151UsdPrice();
  return NextResponse.json({
    ...curve,
    sv151Usd,
    message: curve.configSet
      ? null
      : 'NEXT_PUBLIC_DBC_CONFIG is not set. Create the PoolConfig once, set the pubkey, and rebuild the Next app. Launch will not send a transaction until then.',
  });
}
