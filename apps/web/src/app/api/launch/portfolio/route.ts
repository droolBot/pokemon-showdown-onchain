import { Connection, PublicKey } from '@solana/web3.js';
import { NextResponse, type NextRequest } from 'next/server';
import { enforceRateLimit } from '@/lib/server/ratelimit';
import { readBoard, mainnetConnection } from '@/lib/launch/readMarkets';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** GET /api/launch/portfolio?owner= — balances of pad coins plus recent trades. */
export async function GET(req: NextRequest) {
  const limited = await enforceRateLimit(req, 'launch-portfolio', 30, 60_000);
  if (limited) return limited;
  const owner = req.nextUrl.searchParams.get('owner') ?? '';
  let ownerKey: PublicKey;
  try {
    ownerKey = new PublicKey(owner);
  } catch {
    return NextResponse.json({ error: 'owner wallet is required' }, { status: 400 });
  }
  const board = await readBoard();
  const connection: Connection = mainnetConnection();
  const holdings = [];
  for (const market of board.markets) {
    try {
      const accounts = await connection.getParsedTokenAccountsByOwner(ownerKey, {
        mint: new PublicKey(market.mint),
      });
      const uiAmount = accounts.value.reduce((sum, a) => {
        const amt = a.account.data.parsed?.info?.tokenAmount?.uiAmount ?? 0;
        return sum + amt;
      }, 0);
      if (uiAmount > 0) holdings.push({ ...market, uiAmount });
    } catch {
      /* skip this mint */
    }
  }
  return NextResponse.json({
    owner: ownerKey.toBase58(),
    holdings,
    trades: board.markets.flatMap((m) => m.trades.map((t) => ({ ...t, symbol: m.symbol, mint: m.mint }))).slice(0, 40),
  });
}
