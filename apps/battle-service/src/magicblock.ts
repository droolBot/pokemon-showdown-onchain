import { createHash, randomBytes } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  Connection,
  Keypair,
  PublicKey,
  SystemProgram,
  Transaction,
  TransactionInstruction,
  sendAndConfirmTransaction,
  type AccountMeta,
} from '@solana/web3.js';
import { keypairFromSecret } from '@battler/settlement';
import { logger } from '@battler/server-kit';

/**
 * On-chain record of a staked devnet battle, kept on a MagicBlock Ephemeral Rollup
 * (programs/battle-record). At the start the record is opened on Solana and delegated to the
 * rollup; each turn's log digest is written there (no fee, ~10 ms blocks); the result is written
 * at the end and committed back to Solana. The digests are salted with a value only this server
 * knows until the result reveals it, so nobody can test guesses (an opponent's exact HP) against
 * them mid-battle. All of it is best effort and runs beside the battle:
 * nothing here is awaited by, or touches, the escrow.
 */
const BATTLE_RECORD_PROGRAM = new PublicKey('Azvhui72c4V35D7SiJihig5VwrdBjDxRxqmUigTuCMdD');
const DELEGATION_PROGRAM = new PublicKey('DELeGGvXpWV2fqJUhqcF5ZSYMS4JTLjteaAMARRSaeSh');
const MAGIC_PROGRAM = new PublicKey('Magic11111111111111111111111111111111111111');
const MAGIC_CONTEXT = new PublicKey('MagicContext1111111111111111111111111111111');
/** MagicBlock's public devnet rollup (Asia) and the validator identity that serves it. */
const ER_URL = 'https://devnet-as.magicblock.app';
const ER_VALIDATOR = new PublicKey('MAS1Dt9qreoRMQ14YQuhg8UTZMMzDdKhmkZMECCzk57');

const sha = (data: string | Buffer) => createHash('sha256').update(data).digest();
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** `MAGICBLOCK_SECRET_KEY` (base58 or JSON array) in prod, else the devnet key under `.runtime/`. */
function loadRecorder(): Keypair | null {
  const env = process.env.MAGICBLOCK_SECRET_KEY;
  if (env) {
    try { return keypairFromSecret(env); } catch (e) { logger.error({ err: e }, 'bad MAGICBLOCK_SECRET_KEY'); return null; }
  }
  for (const p of [resolve(process.cwd(), '.runtime/magicblock/recorder-devnet.json'), resolve(process.cwd(), '../../.runtime/magicblock/recorder-devnet.json')]) {
    if (existsSync(p)) {
      try { return Keypair.fromSecretKey(Uint8Array.from(JSON.parse(readFileSync(p, 'utf8')))); } catch { /* ignore */ }
    }
  }
  return null;
}
const recorder = loadRecorder();

export interface BattleRecord {
  address: string;
  /** Call from onTurn, while the log ends at the `|turn|` line. */
  turn(n: number, log: string[]): void;
  finish(winner: string | null, log: string[], logHash: string): void;
}

/** Starts the record of one battle, or returns null when no recorder key is set. Never throws. */
export function openBattleRecord(rpcUrl: string, matchId: string, p1: string, p2: string): BattleRecord | null {
  if (!recorder) return null;
  try {
    return start(recorder, rpcUrl, matchId, [new PublicKey(p1), new PublicKey(p2)]);
  } catch (err) {
    logger.warn({ err, matchId }, 'magicblock record not started — the battle and its escrow carry on');
    return null;
  }
}

function start(signer: Keypair, rpcUrl: string, matchId: string, players: PublicKey[]): BattleRecord {
  const authority = signer.publicKey;
  const matchKey = sha(matchId);
  const battle = PublicKey.findProgramAddressSync([Buffer.from('battle'), authority.toBuffer(), matchKey], BATTLE_RECORD_PROGRAM)[0];
  const base = new Connection(rpcUrl, 'confirmed');
  const er = new Connection(ER_URL, 'confirmed');
  const log = logger.child({ matchId, record: battle.toBase58() });

  const meta = (pubkey: PublicKey, isWritable = false, isSigner = false): AccountMeta => ({ pubkey, isSigner, isWritable });
  const ix = (name: string, keys: AccountMeta[], ...data: Buffer[]) =>
    new TransactionInstruction({
      programId: BATTLE_RECORD_PROGRAM,
      keys,
      data: Buffer.concat([sha(`global:${name}`).subarray(0, 8), ...data]),
    });
  const pda = (seed: string, program: PublicKey) => PublicKey.findProgramAddressSync([Buffer.from(seed), battle.toBuffer()], program)[0];

  // the rollup runs one sequencer: a status without an error is final
  async function sendEr(i: TransactionInstruction): Promise<string> {
    const sig = await er.sendTransaction(new Transaction().add(i), [signer]);
    for (let n = 0; n < 50; n++) {
      const s = (await er.getSignatureStatuses([sig])).value[0];
      if (s?.err) throw new Error(`rollup tx ${sig} failed: ${JSON.stringify(s.err)}`);
      if (s) return sig;
      await sleep(200);
    }
    throw new Error(`rollup tx ${sig} unconfirmed`);
  }

  // one queue per battle, so turns land in order; a step never throws
  let queue: Promise<unknown> = Promise.resolve();
  let dead = false;
  const step = (what: string, run: () => Promise<string>, tries = 1) => {
    queue = queue.then(async () => {
      if (dead) return;
      for (let n = 1; ; n++) {
        try {
          return log.info({ sig: await run() }, `magicblock ${what}`);
        } catch (err) {
          if (n >= tries) {
            if (what === 'open') dead = true;
            return log.warn({ err }, `magicblock ${what} failed — the battle and its escrow carry on`);
          }
          await sleep(1500 * n); // the rollup clones the record on first use
        }
      }
    });
  };

  step('open', () =>
    sendAndConfirmTransaction(
      base,
      new Transaction().add(
        ix('open', [meta(authority, true, true), meta(battle, true), meta(SystemProgram.programId)], matchKey, players[0]!.toBuffer(), players[1]!.toBuffer()),
        ix(
          'delegate',
          [
            meta(authority, true, true),
            meta(pda('buffer', BATTLE_RECORD_PROGRAM), true),
            meta(pda('delegation', DELEGATION_PROGRAM), true),
            meta(pda('delegation-metadata', DELEGATION_PROGRAM), true),
            meta(battle, true),
            meta(BATTLE_RECORD_PROGRAM),
            meta(DELEGATION_PROGRAM),
            meta(SystemProgram.programId),
            meta(ER_VALIDATOR),
          ],
          matchKey,
        ),
      ),
      [signer],
      { commitment: 'confirmed' },
    ),
  );

  const salt = randomBytes(32);
  let cut = 0;
  const digest = (lines: string[]) => {
    const d = sha(Buffer.concat([salt, Buffer.from(lines.slice(cut).join('\n'))]));
    cut = lines.length;
    return d;
  };

  return {
    address: battle.toBase58(),
    turn(n, lines) {
      const turn = Buffer.alloc(4);
      turn.writeUInt32LE(n);
      const d = digest(lines);
      step(`turn ${n}`, () => sendEr(ix('record_turn', [meta(authority, false, true), meta(battle, true)], turn, d)), 4);
    },
    finish(winner, lines, logHash) {
      const won = players.find((p) => p.toBase58() === winner);
      const d = digest(lines);
      step(
        'finish',
        () =>
          sendEr(
            ix(
              'finish',
              [meta(authority, true, true), meta(battle, true), meta(MAGIC_PROGRAM), meta(MAGIC_CONTEXT, true)],
              won ? Buffer.concat([Buffer.from([1]), won.toBuffer()]) : Buffer.from([0]),
              d,
              Buffer.from(logHash, 'hex'),
              salt,
            ),
          ),
        4,
      );
    },
  };
}
