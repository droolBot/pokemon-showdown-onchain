import { NextResponse, type NextRequest } from 'next/server';
import { enforceRateLimit } from '@/lib/server/ratelimit';
import { requireOperator } from '@/lib/server/operator';
import { fetchJupiterQuote, USDC_MINT, WSOL_MINT, type SwapTarget } from '@/lib/launch/treasury';
import { getTreasuryState, convertTreasury } from '@/lib/server/treasuryStore';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const SV151_MINT = 'SV151D5pjygAKA8aJJcKzm4wFnRX5G92Fye94jQJk7g';

/**
 * POST /api/launch/treasury/swap?cluster= — auto-convert accrued SV151/quote
 * → USDC or SOL via Jupiter. Returns the updated treasury state with new
 * buying power. The actual swap tx (Jupiter `/swap`) would be signed by the
 * treasury wallet; here we use the quote's `outAmount` to credit buying power
 * (demo path) and zero the accrued balance.
 */
export async function POST(req: NextRequest) {
  const limited = await enforceRateLimit(req, 'treasury-swap', 20, 60_000);
  if (limited) return limited;
  const denied = requireOperator(req);
  if (denied) return denied;
  const cluster = req.nextUrl.searchParams.get('cluster') === 'devnet' ? 'devnet' : 'mainnet-beta';

  const state = getTreasuryState(cluster);
  const accrued = state.accruedQuote;
  if (accrued === '0') {
    return NextResponse.json({ ...state, error: 'nothing accrued to swap' });
  }

  const target: SwapTarget = state.swapTarget;
  const outputMint = target === 'SOL' ? WSOL_MINT : USDC_MINT[cluster];

  // Devnet has no SV151 → fall back to a notional 1:1 SV151→USDC rate.
  let usdcOut = 0;
  let solOut = 0;
  if (cluster === 'devnet') {
    usdcOut = Number(accrued) / 1_000_000; // 1 SV151 ≈ 1 USDC (notional)
    if (target === 'SOL') {
      solOut = usdcOut / 150; // notional SOL price
      usdcOut = 0;
    }
  } else {
    const quote = await fetchJupiterQuote(SV151_MINT, outputMint, accrued);
    if (!quote) {
      return NextResponse.json({ ...state, error: 'Jupiter quote failed (SV151 may not be listed)' }, { status: 502 });
    }
    const out = Number(quote.outAmount) / (target === 'SOL' ? 1_000_000_000 : 1_000_000);
    if (target === 'SOL') solOut = out;
    else usdcOut = out;
  }

  return NextResponse.json(convertTreasury(cluster, target, usdcOut, solOut));
}
