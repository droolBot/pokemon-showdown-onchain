import { NextResponse, type NextRequest } from 'next/server';
import { enforceRateLimit } from '@/lib/server/ratelimit';
import { readCoin } from '@/lib/launch/readMarkets';
import { DEVNET_RESERVE_WALLET } from '@/lib/meteora/dbc';
import { PAD_ON_DEVNET, QUOTE_DECIMALS } from '@/lib/launch/cluster';
import { getLaunch, type LaunchRecord } from '@/lib/launch/padStore';
import { emptyReserve, LAMPORTS_PER_SOL, RESERVE_FEE_BPS } from '@/lib/launch/cardReserve';
import { peekNextCard } from '@/lib/server/cardReserve';
import { proxiedCardImage } from '@/lib/server/tcg';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type Ctx = { params: Promise<{ mint: string }> };

function reserveView(launch: LaunchRecord) {
  const target = launch.reserveTarget!;
  const r = { ...emptyReserve(), ...launch.reserve };
  const next = peekNextCard(target);
  return {
    target,
    feeSharePct: RESERVE_FEE_BPS / 100,
    wallet: PAD_ON_DEVNET ? DEVNET_RESERVE_WALLET.toBase58() : process.env.RESERVE_WALLET?.trim() || null,
    saved: Number(r.reserveRaw) / 10 ** QUOTE_DECIMALS,
    savedSol: r.solLamports / LAMPORTS_PER_SOL,
    cards: r.cards.map((c) => ({ ...c, image: proxiedCardImage(c.image), priceSol: c.priceLamports / LAMPORTS_PER_SOL })),
    next: next
      ? { mint: next.tokenMint, name: next.name, image: proxiedCardImage(next.image), priceSol: next.priceLamports / LAMPORTS_PER_SOL }
      : null,
    nextLoading: next === undefined,
    lastNote: r.lastNote ?? null,
    lastRunAt: r.lastRunAt ?? null,
  };
}

/** GET /api/launch/coin/[mint] — price, cap, volume, curve, trades, chart points, card reserve. */
export async function GET(req: NextRequest, { params }: Ctx) {
  const { mint } = await params;
  const limited = await enforceRateLimit(req, 'launch-coin', 40, 60_000);
  if (limited) return limited;
  const coin = await readCoin(mint);
  if (!coin) return NextResponse.json({ error: 'coin not found' }, { status: 404 });
  const launch = await getLaunch(mint);
  return NextResponse.json({ coin, reserve: launch?.reserveTarget ? reserveView(launch) : null });
}
