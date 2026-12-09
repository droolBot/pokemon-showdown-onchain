import BN from 'bn.js';
import { PublicKey, Transaction } from '@solana/web3.js';
import { NextResponse, type NextRequest } from 'next/server';
import { getCurrentPoint } from '@meteora-ag/dynamic-bonding-curve-sdk';
import { enforceRateLimit } from '@/lib/server/ratelimit';
import { getLaunch } from '@/lib/launch/padStore';
import { confirmSignature, launchConnection } from '@/lib/launch/readMarkets';
import { QUOTE_DECIMALS } from '@/lib/launch/cluster';
import { LAUNCHPAD_CURVE_INPUT } from '@/lib/meteora/curve';
import { DBC_PROGRAM_ID, getDbcClient } from '@/lib/meteora/dbc';
import { uiToRaw } from '@/lib/meteora/price';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const SLIPPAGE_BPS = 300;

type Body = { mint?: string; side?: string; amount?: string | number; owner?: string; signedTx?: string };

const fail = (error: string, status = 400) => NextResponse.json({ error }, { status });

/**
 * POST /api/launch/swap — buy or sell a pad coin on its bonding curve.
 *   { mint, side: 'buy'|'sell', amount, owner } → unsigned swap tx + quote
 *   { mint, signedTx }                         → broadcast the wallet-signed swap
 * Buy spends `amount` of the quote (test SOL on devnet); sell spends `amount` coins.
 */
export async function POST(req: NextRequest) {
  const limited = await enforceRateLimit(req, 'launch-swap', 30, 60_000);
  if (limited) return limited;

  let body: Body;
  try {
    body = (await req.json()) as Body;
  } catch {
    return fail('invalid JSON');
  }
  const launch = body.mint ? await getLaunch(body.mint) : null;
  if (!launch || launch.status !== 'live' || !launch.pool) return fail('not a live coin on this pad', 404);
  const conn = launchConnection();

  if (body.signedTx) {
    let tx: Transaction;
    try {
      tx = Transaction.from(Buffer.from(body.signedTx, 'base64'));
    } catch {
      return fail('signed transaction could not be decoded');
    }
    const mentioned = new Set<string>();
    for (const ix of tx.instructions) {
      mentioned.add(ix.programId.toBase58());
      for (const k of ix.keys) mentioned.add(k.pubkey.toBase58());
    }
    if (!mentioned.has(DBC_PROGRAM_ID.toBase58()) || !mentioned.has(launch.pool)) {
      return fail('not a swap on this coin');
    }
    try {
      const signature = await conn.sendRawTransaction(tx.serialize(), { skipPreflight: false });
      await confirmSignature(conn, signature);
      return NextResponse.json({ signature });
    } catch (e) {
      return fail(e instanceof Error ? e.message : 'swap failed', 500);
    }
  }

  const sell = body.side === 'sell';
  if (!sell && body.side !== 'buy') return fail("side must be 'buy' or 'sell'");
  let owner: PublicKey;
  try {
    owner = new PublicKey(body.owner ?? '');
  } catch {
    return fail('connect a wallet first');
  }
  const baseDecimals = LAUNCHPAD_CURVE_INPUT.tokenBaseDecimal;
  const amountIn = uiToRaw(String(body.amount ?? ''), sell ? baseDecimals : QUOTE_DECIMALS);
  if (amountIn <= 0n) return fail('enter an amount above zero');

  try {
    const client = getDbcClient(conn);
    const pool = new PublicKey(launch.pool);
    const virtualPool = await client.state.getPool(pool);
    if (!virtualPool) return fail('pool not found on-chain', 404);
    const config = await client.state.getPoolConfig(virtualPool.poolState.config);
    if (!config) return fail('pool config not found on-chain', 404);
    const quote = client.pool.swapQuote({
      virtualPool,
      config,
      swapBaseForQuote: sell,
      amountIn: new BN(amountIn.toString()),
      slippageBps: SLIPPAGE_BPS,
      hasReferral: false,
      eligibleForFirstSwapWithMinFee: false,
      currentPoint: await getCurrentPoint(conn, config.activationType),
    });
    const tx = await client.pool.swap({
      amountIn: new BN(amountIn.toString()),
      minimumAmountOut: quote.minimumAmountOut,
      swapBaseForQuote: sell,
      owner,
      pool,
      referralTokenAccount: null,
    });
    const { blockhash, lastValidBlockHeight } = await conn.getLatestBlockhash('confirmed');
    tx.recentBlockhash = blockhash;
    tx.lastValidBlockHeight = lastValidBlockHeight;
    tx.feePayer = owner;
    const outUnit = 10 ** (sell ? QUOTE_DECIMALS : baseDecimals);
    return NextResponse.json({
      tx: Buffer.from(tx.serialize({ requireAllSignatures: false, verifySignatures: false })).toString('base64'),
      outUi: Number(quote.outputAmount.toString()) / outUnit,
      minOutUi: Number(quote.minimumAmountOut.toString()) / outUnit,
    });
  } catch (e) {
    return fail(e instanceof Error ? e.message : 'could not build the swap', 500);
  }
}
