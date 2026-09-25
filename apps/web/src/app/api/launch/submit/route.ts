import { PublicKey, Transaction } from '@solana/web3.js';
import { NextResponse, type NextRequest } from 'next/server';
import { enforceRateLimit } from '@/lib/server/ratelimit';
import { payloadHasSecret } from '@/lib/launch/guard';
import { getLaunch, upsertLaunch } from '@/lib/launch/padStore';
import { mainnetConnection } from '@/lib/launch/readMarkets';
import { peekLaunchpadConfig } from '@/lib/meteora/dbc';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * POST /api/launch/submit — broadcast a wallet-signed createPool transaction.
 * Does not accept mint secrets. Refuses when the shared config pubkey is unset.
 */
export async function POST(req: NextRequest) {
  const limited = await enforceRateLimit(req, 'launch-submit', 8, 60_000);
  if (limited) return limited;

  if (!peekLaunchpadConfig()) {
    return NextResponse.json(
      { error: 'NEXT_PUBLIC_DBC_CONFIG is not set. Refusing to send a pool transaction.' },
      { status: 409 },
    );
  }

  let body: { signedTx?: string; mint?: string };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: 'invalid JSON' }, { status: 400 });
  }
  if (payloadHasSecret(body)) {
    return NextResponse.json({ error: 'mint secrets are not accepted' }, { status: 400 });
  }
  if (!body.signedTx || !body.mint) {
    return NextResponse.json({ error: 'signedTx and mint are required' }, { status: 400 });
  }

  const pending = await getLaunch(body.mint);
  if (!pending || pending.status !== 'pending') {
    return NextResponse.json({ error: 'no pending launch for that mint' }, { status: 404 });
  }
  if (Date.now() - Date.parse(pending.createdAt) > 20 * 60 * 1000) {
    return NextResponse.json({ error: 'pending launch expired — prepare again' }, { status: 409 });
  }

  let tx: Transaction;
  try {
    tx = Transaction.from(Buffer.from(body.signedTx, 'base64'));
  } catch {
    return NextResponse.json({ error: 'signed transaction could not be decoded' }, { status: 400 });
  }

  const signers = tx.signatures.map((s) => s.publicKey.toBase58());
  if (!signers.includes(pending.mint) || !signers.includes(pending.creator)) {
    return NextResponse.json({ error: 'transaction signers do not match this launch' }, { status: 400 });
  }
  if (signers.includes(pending.config)) {
    return NextResponse.json({ error: 'refusing a transaction that signs the PoolConfig' }, { status: 400 });
  }
  if (tx.signatures.some((s) => !s.signature || s.signature.length === 0)) {
    return NextResponse.json({ error: 'transaction is missing a signature' }, { status: 400 });
  }
  const mentioned = new Set<string>();
  for (const ix of tx.instructions) {
    mentioned.add(ix.programId.toBase58());
    for (const k of ix.keys) mentioned.add(k.pubkey.toBase58());
  }
  if (!mentioned.has(pending.config) || !mentioned.has(pending.mint)) {
    return NextResponse.json({ error: 'transaction is not the prepared pool create' }, { status: 400 });
  }
  try {
    new PublicKey(pending.pool);
  } catch {
    return NextResponse.json({ error: 'pending pool address is invalid' }, { status: 400 });
  }

  const connection = mainnetConnection();
  try {
    const raw = tx.serialize();
    const signature = await connection.sendRawTransaction(raw, { skipPreflight: false });
    await connection.confirmTransaction(
      {
        signature,
        blockhash: tx.recentBlockhash!,
        lastValidBlockHeight: tx.lastValidBlockHeight!,
      },
      'confirmed',
    );
    await upsertLaunch({ ...pending, status: 'live', signature });
    return NextResponse.json({
      signature,
      mint: pending.mint,
      pool: pending.pool,
      config: pending.config,
    });
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : 'pool transaction failed' },
      { status: 500 },
    );
  }
}
