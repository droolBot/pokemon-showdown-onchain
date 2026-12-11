import { Connection, PublicKey } from '@solana/web3.js';
import { TOKEN_2022_PROGRAM_ID, TOKEN_PROGRAM_ID } from '@solana/spl-token';
import { NextResponse, type NextRequest } from 'next/server';
import { enforceRateLimit } from '@/lib/server/ratelimit';
import { readBoard, launchConnection } from '@/lib/launch/readMarkets';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** GET /api/launch/portfolio?owner= — the pad coins a wallet holds and launched, plus recent trades. */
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
  const connection: Connection = launchConnection();
  // Two RPC calls whatever the number of coins: every token account the wallet has under the
  // classic and the 2022 token programs, matched against the pad's mints.
  const accounts = (programId: PublicKey) =>
    connection.getParsedTokenAccountsByOwner(ownerKey, { programId }).then((r) => r.value).catch(() => []);
  const [board, classic, t22] = await Promise.all([readBoard(), accounts(TOKEN_PROGRAM_ID), accounts(TOKEN_2022_PROGRAM_ID)]);
  const held = new Map<string, number>();
  for (const a of [...classic, ...t22]) {
    const info = a.account.data.parsed?.info;
    const amt = Number(info?.tokenAmount?.uiAmount ?? 0);
    if (info?.mint && amt > 0) held.set(info.mint, (held.get(info.mint) ?? 0) + amt);
  }
  const holdings = board.markets.filter((m) => held.has(m.mint)).map((m) => ({ ...m, uiAmount: held.get(m.mint)! }));
  return NextResponse.json({
    owner: ownerKey.toBase58(),
    holdings,
    /** coins this wallet launched */
    created: board.markets.filter((m) => m.creator === ownerKey.toBase58()),
    trades: board.markets.flatMap((m) => m.trades.map((t) => ({ ...t, symbol: m.symbol, mint: m.mint }))).slice(0, 40),
  });
}
