import { describe, expect, it } from 'vitest';
import {
  Keypair,
  SystemProgram,
  Transaction,
  TransactionMessage,
  VersionedTransaction,
  type Connection,
} from '@solana/web3.js';
import { WalletNotReadyError, WalletReadyState, WalletSignTransactionError } from '@solana/wallet-adapter-base';
import { PrivyWalletAdapter, type PrivySigner } from '../privyWallet';

const BLOCKHASH = Keypair.generate().publicKey.toBase58();

/** Stands in for Privy's wallet: signs the bytes with a local key, like signTransaction does. */
function keySigner(kp: Keypair): PrivySigner {
  return {
    address: kp.publicKey.toBase58(),
    sign: async (bytes) => {
      try {
        const v = VersionedTransaction.deserialize(bytes);
        if (v.version === 0) {
          v.sign([kp]);
          return v.serialize();
        }
      } catch {
        /* legacy */
      }
      const t = Transaction.from(bytes);
      t.partialSign(kp);
      return t.serialize({ requireAllSignatures: false });
    },
  };
}

function fakeConnection() {
  const sent: Uint8Array[] = [];
  const conn = {
    sendRawTransaction: async (raw: Uint8Array) => {
      sent.push(raw);
      return 'sig';
    },
    getLatestBlockhash: async () => ({ blockhash: BLOCKHASH, lastValidBlockHeight: 1 }),
  } as unknown as Connection;
  return { conn, sent };
}

describe('PrivyWalletAdapter', () => {
  it('is not ready (hidden, no auto-connect) until the bridge hands it a signer', async () => {
    const a = new PrivyWalletAdapter();
    const states: WalletReadyState[] = [];
    a.on('readyStateChange', (s) => states.push(s));
    expect(a.readyState).toBe(WalletReadyState.NotDetected);
    await expect(a.connect()).rejects.toBeInstanceOf(WalletNotReadyError);
    const user = Keypair.generate();
    a.setSigner(keySigner(user));
    expect(states).toEqual([WalletReadyState.Installed]);
    await a.connect();
    expect(a.publicKey?.equals(user.publicKey)).toBe(true);
  });

  it('signs a market buy the vault already co-signed, keeping the vault signature', async () => {
    const user = Keypair.generate();
    const vault = Keypair.generate();
    const a = new PrivyWalletAdapter();
    a.setSigner(keySigner(user));
    await a.connect();

    const tx = new Transaction({ feePayer: user.publicKey, recentBlockhash: BLOCKHASH }).add(
      SystemProgram.transfer({ fromPubkey: user.publicKey, toPubkey: vault.publicKey, lamports: 1000 }),
      SystemProgram.transfer({ fromPubkey: vault.publicKey, toPubkey: user.publicKey, lamports: 1 }),
    );
    tx.partialSign(vault);
    const vaultSig = Buffer.from(tx.signatures.find((s) => s.publicKey.equals(vault.publicKey))!.signature!);

    const { conn, sent } = fakeConnection();
    // round-trip through the wire format, as the app does with server-built transactions
    const fromServer = Transaction.from(tx.serialize({ requireAllSignatures: false }));
    await a.sendTransaction(fromServer, conn);

    const landed = Transaction.from(sent[0]!);
    expect(landed.verifySignatures()).toBe(true);
    expect(Buffer.from(landed.signatures.find((s) => s.publicKey.equals(vault.publicKey))!.signature!)).toEqual(vaultSig);
  });

  it('signs a plain stake transfer and a v0 transaction', async () => {
    const user = Keypair.generate();
    const a = new PrivyWalletAdapter();
    a.setSigner(keySigner(user));
    await a.connect();
    const ix = SystemProgram.transfer({ fromPubkey: user.publicKey, toPubkey: Keypair.generate().publicKey, lamports: 5 });

    const { conn, sent } = fakeConnection();
    await a.sendTransaction(new Transaction().add(ix), conn); // fee payer + blockhash filled in
    expect(Transaction.from(sent[0]!).verifySignatures()).toBe(true);

    const v0 = new VersionedTransaction(
      new TransactionMessage({ payerKey: user.publicKey, recentBlockhash: BLOCKHASH, instructions: [ix] }).compileToV0Message(),
    );
    const signed = await a.signTransaction(v0);
    expect(signed.signatures[0]!.some((b) => b !== 0)).toBe(true);
  });

  it('reports a closed Privy prompt as a rejection, and disconnects when the wallet changes', async () => {
    const user = Keypair.generate();
    const a = new PrivyWalletAdapter();
    a.setSigner({ address: user.publicKey.toBase58(), sign: async () => { throw new Error('User exited the modal'); } });
    await a.connect();
    const tx = new Transaction({ feePayer: user.publicKey, recentBlockhash: BLOCKHASH }).add(
      SystemProgram.transfer({ fromPubkey: user.publicKey, toPubkey: user.publicKey, lamports: 1 }),
    );
    const err = await a.signTransaction(tx).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(WalletSignTransactionError);
    expect((err as Error).message).toMatch(/user rejected/i);

    let disconnected = false;
    a.on('disconnect', () => (disconnected = true));
    a.setSigner(keySigner(Keypair.generate()));
    expect(disconnected).toBe(true);
    expect(a.publicKey).toBeNull();
  });
});
