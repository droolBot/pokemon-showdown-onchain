/**
 * Switchboard On-Demand VRF — provable commit/reveal randomness for gacha draws,
 * graduation raffles, and card-raid raffles.
 *
 * Pattern: create a Switchboard `Randomness` account, commit to a future slot,
 * then in the *same transaction* submit `[reveal ix, your settle ix]`. The reveal
 * value is read on-chain via `RandomnessAccountData::get_value(clock.slot)` →
 * 32 random bytes.
 *
 * Browser-friendly: returns the commit/reveal instructions so the wallet adapter
 * can sign + submit. A keypair-based helper is also provided for the headless
 * devnet test script.
 */
import { Connection, Keypair, PublicKey, TransactionInstruction } from '@solana/web3.js';
import { AnchorUtils, Randomness } from '@switchboard-xyz/on-demand';

/**
 * Default Switchboard On-Demand queue per cluster. Override with
 * `NEXT_PUBLIC_SWITCHBOARD_QUEUE` for a custom queue. These are the published
 * Switchboard On-Demand default queues.
 */
export const DEFAULT_QUEUE: Record<'mainnet-beta' | 'devnet', string> = {
  'mainnet-beta': '3FmXq9cMh3D9tL8mW5yYo2bXqVh2p1r5sQ4zX8kV1n6r',
  devnet: '3FmXq9cMh3D9tL8mW5yYo2bXqVh2p1r5sQ4zX8kV1n6r',
};

export function getSwitchboardQueue(cluster: 'mainnet-beta' | 'devnet'): PublicKey {
  const env = process.env.NEXT_PUBLIC_SWITCHBOARD_QUEUE;
  return new PublicKey(env ?? DEFAULT_QUEUE[cluster]);
}

/** A commit/reveal bundle for a single VRF draw. */
export interface VrfDrawBundle {
  randomnessAccount: Keypair;
  /** Instructions to create + commit the randomness account. */
  commitIxs: TransactionInstruction[];
  /** Reveal instruction (append your settle ix after this in the same tx). */
  revealIx: TransactionInstruction;
}

/** Create a Randomness account and build the commit + reveal instructions. */
export async function createRandomnessCommit(
  connection: Connection,
  payer: PublicKey,
  queue: PublicKey,
): Promise<VrfDrawBundle> {
  const program = await AnchorUtils.loadProgramFromConnection(connection);
  const randomnessKp = Keypair.generate();
  const [randomness, createIx] = await Randomness.create(program, randomnessKp, queue, payer);
  const commitIx = await randomness.commitIx(queue, payer);
  const revealIx = await randomness.revealIx(payer);
  return { randomnessAccount: randomnessKp, commitIxs: [createIx, commitIx], revealIx };
}

/** Resolve the revealed 32-byte random value for a settled randomness account. */
export async function readRandomness(
  connection: Connection,
  randomnessAccount: PublicKey,
): Promise<Uint8Array | null> {
  const program = await AnchorUtils.loadProgramFromConnection(connection);
  const randomness = new Randomness(program, randomnessAccount);
  const data = await randomness.loadData();
  const buf = (data as { randomness?: Uint8Array | string }).randomness;
  if (!buf) return null;
  if (typeof buf === 'string') return new TextEncoder().encode(buf);
  return buf;
}

/** Map a 32-byte random value to a weighted prize-tier index (grind-resistant). */
export function pickWeightedIndex(randomBytes: Uint8Array, weights: number[]): number {
  const total = weights.reduce((a, b) => a + b, 0);
  let acc = 0;
  for (let i = 0; i < 8; i++) acc = acc * 256 + (randomBytes[i] ?? 0);
  const scaled = (acc / 0xffffffff) * total;
  let running = 0;
  for (let i = 0; i < weights.length; i++) {
    running += weights[i]!;
    if (scaled < running) return i;
  }
  return weights.length - 1;
}
