import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  Connection,
  Keypair,
  LAMPORTS_PER_SOL,
  PublicKey,
  SystemProgram,
  Transaction,
  TransactionInstruction,
  type AccountMeta,
} from '@solana/web3.js';
import { hmacHex, loadServerConfig, logger } from '@battler/server-kit';
import { SPACE, describeTurns, encodeTurns, str, u32 } from './battleText.js';

/**
 * Every devnet battle, turn by turn and in words, in an account on Solana (programs/battle-record).
 * While the battle runs the account lives on a MagicBlock Ephemeral Rollup, where writing a turn is
 * free; when it ends the account is committed back to Solana. If MagicBlock can't be reached, at the
 * start or at any point after, the finished battle is saved to Solana directly instead.
 * All of it runs beside the battle: nothing here is awaited by, or touches, the escrow.
 */
const BATTLE_RECORD_PROGRAM = new PublicKey('Azvhui72c4V35D7SiJihig5VwrdBjDxRxqmUigTuCMdD');
const DELEGATION_PROGRAM = new PublicKey('DELeGGvXpWV2fqJUhqcF5ZSYMS4JTLjteaAMARRSaeSh');
const MAGIC_PROGRAM = new PublicKey('Magic11111111111111111111111111111111111111');
const MAGIC_CONTEXT = new PublicKey('MagicContext1111111111111111111111111111111');
/** MagicBlock's public devnet rollups: whichever answers first is the nearest one that is up. */
const ROLLUPS = ['https://devnet-as.magicblock.app', 'https://devnet-eu.magicblock.app', 'https://devnet-us.magicblock.app'];
const DEVNET_FAUCET = 'https://rpc.magicblock.app/devnet';

/** Where a record keeps its result; 0 while the battle runs. */
const RESULT_AT = 104;

const sha = (data: string) => createHash('sha256').update(data).digest();
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** web3.js waits forever on a server that hangs, so every call gets 10 s. */
const timed: typeof fetch = (url, init) => fetch(url, { ...init, signal: AbortSignal.timeout(10_000) });
const connect = (url: string) => new Connection(url, { commitment: 'confirmed', fetch: timed as never });

/**
 * The key that pays for the records and signs them. In production it is made from LOG_SIGNING_SECRET,
 * so there is nothing extra to set; locally that secret is the public default, so the key is a file.
 */
function loadRecorder(): Keypair | null {
  const { isProd, logSigning } = loadServerConfig();
  if (isProd) return Keypair.fromSeed(Buffer.from(hmacHex(logSigning.secret, 'battle recorder'), 'hex'));
  const file = ['.', '../..'].map((dir) => resolve(dir, '.runtime/magicblock/recorder-devnet.json')).find((p) => existsSync(p));
  return file ? Keypair.fromSecretKey(Uint8Array.from(JSON.parse(readFileSync(file, 'utf8')))) : null;
}

/** For /health: the wallet that pays for the records and the devnet SOL it held at the last look. */
export const recorder: { wallet: string | null; sol: number | null } = { wallet: null, sol: null };

let askedAt = 0;
/** Look at the recorder's devnet SOL and ask the faucet for more when it runs low. Never throws. */
export async function fundRecorder(rpcUrl: string): Promise<void> {
  try {
    const key = loadRecorder()?.publicKey;
    if (!key) return;
    recorder.wallet = key.toBase58();
    recorder.sol = (await connect(rpcUrl).getBalance(key)) / LAMPORTS_PER_SOL;
    // a battle costs about 0.01, so this asks with some 30 battles left, at most every 10 minutes
    if (recorder.sol > 0.3 || Date.now() < askedAt + 600_000) return;
    askedAt = Date.now();
    await connect(DEVNET_FAUCET).requestAirdrop(key, LAMPORTS_PER_SOL);
    setTimeout(() => void fundRecorder(rpcUrl), 20_000).unref(); // look again, for /health
  } catch (err) {
    logger.warn({ err, ...recorder }, 'could not check or top up the battle recorder');
  }
}

export interface BattleRecord {
  /** Call as each turn ends. */
  turn(log: string[]): void;
  /** Call once the battle is settled. Gives the record's address when it is on Solana, or null. Never rejects. */
  finish(winner: string | null, log: string[], logHash: string): Promise<string | null>;
}

/** Starts the record of one battle, or returns null when there is no recorder key. Never throws. */
export function openBattleRecord(rpcUrl: string, matchId: string, p1: string, p2: string): BattleRecord | null {
  try {
    const signer = loadRecorder();
    return signer && start(signer, rpcUrl, matchId, new PublicKey(p1), new PublicKey(p2));
  } catch (err) {
    logger.error({ err, matchId }, 'battle record not started; the battle and its escrow carry on');
    return null;
  }
}

function start(signer: Keypair, rpcUrl: string, matchId: string, p1: PublicKey, p2: PublicKey): BattleRecord {
  const me = signer.publicKey;
  const base = connect(rpcUrl);
  const log = logger.child({ matchId });

  const meta = (pubkey: PublicKey, isWritable = false, isSigner = false): AccountMeta => ({ pubkey, isSigner, isWritable });
  const ix = (name: string, keys: AccountMeta[], ...data: Buffer[]) =>
    new TransactionInstruction({
      programId: BATTLE_RECORD_PROGRAM,
      keys,
      data: Buffer.concat([sha(`global:${name}`).subarray(0, 8), ...data]),
    });
  const pda = (program: PublicKey, ...seeds: Uint8Array[]) => PublicKey.findProgramAddressSync(seeds, program)[0];
  const seed = (s: string) => Buffer.from(s);

  // the record on the rollup, and the one the battle goes to when the rollup can't be used
  const liveKey = sha(matchId);
  const directKey = sha(`${matchId} direct`);
  const live = pda(BATTLE_RECORD_PROGRAM, seed('battle'), me.toBuffer(), liveKey);
  const direct = pda(BATTLE_RECORD_PROGRAM, seed('battle'), me.toBuffer(), directKey);

  async function send(conn: Connection, ...ixs: TransactionInstruction[]): Promise<void> {
    const { blockhash, lastValidBlockHeight } = await conn.getLatestBlockhash();
    const tx = new Transaction({ feePayer: me, blockhash, lastValidBlockHeight }).add(...ixs);
    tx.sign(signer);
    const sig = await conn.sendRawTransaction(tx.serialize());
    for (let n = 0; n < 60; n++) {
      const s = (await conn.getSignatureStatuses([sig])).value[0];
      if (s?.err) throw new Error(`transaction ${sig} failed: ${JSON.stringify(s.err)}`);
      // the rollup runs one sequencer, so there any status is final
      if (s && (conn !== base || s.confirmationStatus !== 'processed')) return;
      await sleep(conn === base ? 1_000 : 200);
    }
    throw new Error(`transaction ${sig} unconfirmed`);
  }

  const openIx = (record: PublicKey, key: Buffer, space: number) =>
    ix(
      'open',
      [meta(me, true, true), meta(record, true), meta(SystemProgram.programId)],
      key, str(matchId), p1.toBuffer(), p2.toBuffer(), u32(space).subarray(0, 2),
    );
  const finishIx = (record: PublicKey, winner: string | null, logHash: string) =>
    ix(
      'finish',
      [meta(me, false, true), meta(record, true)],
      Buffer.from([winner === null ? 3 : winner === p1.toBase58() ? 1 : 2]), Buffer.from(logHash, 'hex'),
    );

  /** Send every turn from number `from` on, as many to a transaction as fit. */
  async function write(conn: Connection, record: PublicKey, lines: Buffer[], from: number, wrote?: (turns: number) => void) {
    while (from < lines.length) {
      let to = from + 1;
      while (to < lines.length && Buffer.concat(lines.slice(from, to + 1)).length <= 900) to++;
      const at = Buffer.concat(lines.slice(0, from)).length;
      const chunk = Buffer.concat(lines.slice(from, to));
      await send(conn, ix('write', [meta(me, false, true), meta(record, true)], u32(at), u32(to), u32(chunk.length), chunk));
      wrote?.(to);
      from = to;
    }
  }

  let er: Connection | null = null; // the rollup, once it holds the record
  let saved = 0; // turns it has confirmed

  async function open(): Promise<void> {
    await fundRecorder(rpcUrl);
    const { conn, validator } = await Promise.any(
      ROLLUPS.map(async (url) => {
        const res = await timed(url, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: '{"jsonrpc":"2.0","id":1,"method":"getIdentity"}',
        });
        const { result } = (await res.json()) as { result: { identity: string } };
        return { conn: connect(url), validator: new PublicKey(result.identity) };
      }),
    );
    for (let n = 1; ; n++) {
      try {
        // one transaction opens and delegates, so a record that is there was delegated by an earlier try
        if (!(await base.getAccountInfo(live))) {
          await send(
            base,
            openIx(live, liveKey, SPACE),
            ix(
              'delegate',
              [
                meta(me, true, true),
                meta(pda(BATTLE_RECORD_PROGRAM, seed('buffer'), live.toBuffer()), true),
                meta(pda(DELEGATION_PROGRAM, seed('delegation'), live.toBuffer()), true),
                meta(pda(DELEGATION_PROGRAM, seed('delegation-metadata'), live.toBuffer()), true),
                meta(live, true),
                meta(BATTLE_RECORD_PROGRAM),
                meta(DELEGATION_PROGRAM),
                meta(SystemProgram.programId),
                meta(validator),
              ],
              liveKey,
            ),
          );
        }
        er = conn;
        return;
      } catch (err) {
        if (n === 3) throw err;
        await sleep(2_000 * n);
      }
    }
  }

  /** Write the end on the rollup and wait for the record to come back to Solana. */
  async function finishOnRollup(er: Connection, lines: Buffer[], winner: string | null, logHash: string): Promise<boolean> {
    let polls = 5; // even if every try failed, the last one may have gone through unseen
    for (let n = 1; n <= 3; n++) {
      try {
        await write(er, live, lines, saved, (turns) => { saved = turns; });
        await send(er, finishIx(live, winner, logHash), ix('settle', [meta(me, true, true), meta(live, true), meta(MAGIC_PROGRAM), meta(MAGIC_CONTEXT, true)]));
        polls = 30;
        break;
      } catch (err) {
        log.warn({ err }, 'battle record: the rollup did not take the result');
        await sleep(2_000 * n);
      }
    }
    for (; polls > 0; polls--) {
      const acc = await base.getAccountInfo(live).catch(() => null);
      if (acc?.owner.equals(BATTLE_RECORD_PROGRAM) && acc.data[RESULT_AT]) {
        await send(base, ix('trim', [meta(me, true, true), meta(live, true)])).catch((err) => log.warn({ err }, 'battle record: unused rent not returned'));
        return true;
      }
      await sleep(2_000);
    }
    return false;
  }

  /** Save the whole battle on Solana itself. Each try picks up from what the chain already has. */
  async function saveDirectly(lines: Buffer[], winner: string | null, logHash: string): Promise<void> {
    for (let n = 1; ; n++) {
      try {
        const have = await base.getAccountInfo(direct);
        if (have?.data[RESULT_AT]) return;
        if (!have) await send(base, openIx(direct, directKey, Buffer.concat(lines).length));
        await write(base, direct, lines, 0);
        await send(base, finishIx(direct, winner, logHash));
        return;
      } catch (err) {
        if (n === 6) throw err;
        log.warn({ err }, 'battle record: saving to Solana failed, trying again');
        await sleep(5_000 * 2 ** (n - 1));
      }
    }
  }

  let queue = open().catch((err) => log.warn({ err }, 'battle record: no rollup, so the battle is saved to Solana when it ends'));
  let latest: string[] = [];
  let waiting = false;

  return {
    turn(lines) {
      latest = lines.slice();
      if (waiting) return; // the write that is waiting its turn will carry this one too
      waiting = true;
      queue = queue
        .then(async () => {
          waiting = false;
          if (er) await write(er, live, encodeTurns(describeTurns(latest)), saved, (turns) => { saved = turns; });
        })
        .catch((err) => log.warn({ err }, 'battle record: a turn did not reach the rollup, the next one carries it'));
    },
    async finish(winner, fullLog, logHash) {
      try {
        await queue;
        const lines = encodeTurns(describeTurns(fullLog));
        const onRollup = !!er && (await finishOnRollup(er, lines, winner, logHash));
        if (!onRollup) await saveDirectly(lines, winner, logHash);
        const record = (onRollup ? live : direct).toBase58();
        log.info({ record, turns: lines.length - 1, via: onRollup ? 'magicblock' : 'solana' }, 'battle saved on Solana');
        return record;
      } catch (err) {
        log.error({ err }, 'BATTLE NOT SAVED ON SOLANA');
        return null;
      }
    },
  };
}
