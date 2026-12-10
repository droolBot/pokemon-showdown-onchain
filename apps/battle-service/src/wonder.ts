/**
 * Wonder Trade — deposit a card cNFT into escrow, get paired with a random
 * other trainer, and the escrow swaps the two cards in ONE atomic transaction.
 * Mirrors the SOL-wager escrow discipline: chain state is verified server-side,
 * every failure is reported to the player (never silent), refunds on leave.
 */
import { Connection, Transaction } from '@solana/web3.js';
import { v4 as uuid } from 'uuid';
import type { Server } from 'socket.io';
import type { ClientToServerEvents, ServerToClientEvents, SocketData } from '@battler/core';
import {
  buildBubblegumTransferIx,
  buildCnftDepositTx,
  confirmCnftOwner,
  getAssetWithProof,
  transferCnftFromEscrow,
  verifyCnftDeposit,
  type CnftEscrowConfig,
} from '@battler/settlement';
import { clusterForNetwork, logger } from '@battler/server-kit';
import { getEffectiveDasSettings } from '@battler/ingest';
import { assets, wonderTrades } from '@battler/repositories';
import { loadEscrowKeypair } from './settlement.js';

type Io = Server<ClientToServerEvents, ServerToClientEvents, Record<string, never>, SocketData>;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export class WonderTrade {
  private readonly escrow = loadEscrowKeypair();
  // ponytail: in-process serialization of pairing — battle-service is a single
  // instance; move to SELECT … FOR UPDATE SKIP LOCKED if it ever scales out.
  private chain: Promise<unknown> = Promise.resolve();

  constructor(private readonly io: Io) {}

  get enabled(): boolean {
    return !!this.escrow;
  }

  private tell(pubkey: string, p: Parameters<ServerToClientEvents['wonder:update']>[0]): void {
    this.io.to(`user:${pubkey}`).emit('wonder:update', p);
  }

  private async rpcUrl(): Promise<string> {
    const eff = await getEffectiveDasSettings();
    const url = clusterForNetwork(eff.mode) === 'mainnet-beta' ? eff.heliusRpcUrl : eff.heliusDevnetRpcUrl;
    if (!url) throw new Error('No RPC configured for the active network');
    return url;
  }

  /** On connect: restore a queued entry so a reload never "loses" a deposit. */
  async announce(pubkey: string): Promise<void> {
    try {
      const row = await wonderTrades.activeFor(pubkey);
      if (row?.status === 'queued') this.tell(pubkey, { status: 'queued' });
    } catch { /* cosmetic only */ }
  }

  /** Step 1 — validate ownership and send back an unsigned deposit transaction. */
  async intent(pubkey: string, assetId: string): Promise<void> {
    try {
      if (!this.escrow) throw new Error('Wonder Trade is unavailable — escrow is not configured');
      const existing = await wonderTrades.activeFor(pubkey);
      if (existing?.status === 'queued') throw new Error('You already have a card in the Wonder Trade queue');
      const rec = await assets.getAsset(assetId);
      if (!rec || rec.ownerPubkey !== pubkey) throw new Error('You do not own that card');

      const rpc = await this.rpcUrl();
      const data = await getAssetWithProof(rpc, assetId);
      if (data.owner !== pubkey) throw new Error('On-chain owner mismatch — re-sync your collection');

      const conn = new Connection(rpc, 'confirmed');
      const { blockhash } = await conn.getLatestBlockhash('confirmed');
      const tx = buildCnftDepositTx(data, this.escrow.publicKey.toBase58(), blockhash, { feePayer: pubkey });
      this.io.to(`user:${pubkey}`).emit('wonder:tx', {
        assetId,
        txBase64: tx.serialize({ requireAllSignatures: false, verifySignatures: false }).toString('base64'),
        escrow: this.escrow.publicKey.toBase58(),
      });
    } catch (e) {
      this.tell(pubkey, { status: 'error', message: e instanceof Error ? e.message : 'Wonder Trade error' });
    }
  }

  /** Step 2 — the client sent the signed deposit; verify escrow custody, queue, try to pair. */
  async join(pubkey: string, assetId: string, signature: string): Promise<void> {
    try {
      if (!this.escrow) throw new Error('Wonder Trade is unavailable — escrow is not configured');
      const rpc = await this.rpcUrl();
      // The signature must be THIS player's transfer of THIS card into escrow: the escrow also
      // holds the market's stock, so custody alone would let anyone queue a card they never owned.
      const conn = new Connection(rpc, 'confirmed');
      const want = { signature, assetId, from: pubkey, to: this.escrow.publicKey.toBase58() };
      let dep = await verifyCnftDeposit(conn, want);
      for (let i = 0; i < 12 && !dep.ok && dep.pending; i++) {
        await sleep(2_500);
        dep = await verifyCnftDeposit(conn, want);
      }
      if (!dep.ok) throw new Error(dep.reason);
      // DAS indexing lags the transfer by a few seconds — poll before giving up.
      let held = false;
      for (let i = 0; i < 10 && !held; i++) {
        held = await confirmCnftOwner(rpc, assetId, this.escrow.publicKey.toBase58());
        if (!held) await sleep(2_000);
      }
      if (!held) throw new Error('Deposit not visible on-chain yet — wait a moment and rejoin (your card is safe in escrow)');

      await wonderTrades.enqueue({ id: uuid(), pubkey, assetId, depositSig: signature });
      this.tell(pubkey, { status: 'queued' });
      logger.info({ pubkey, assetId }, 'wonder trade queued');

      this.chain = this.chain.then(() => this.tryPair(pubkey)).catch((e) => {
        logger.error({ err: e }, 'wonder pair failed');
        this.tell(pubkey, { status: 'error', message: e instanceof Error ? e.message : 'Pairing failed — your card stays queued' });
      });
      await this.chain;
    } catch (e) {
      this.tell(pubkey, { status: 'error', message: e instanceof Error ? e.message : 'Wonder Trade error' });
    }
  }

  /** Swap the two oldest queued cards from different trainers — one atomic tx. */
  private async tryPair(pubkey: string): Promise<void> {
    if (!this.escrow) return;
    const mine = await wonderTrades.activeFor(pubkey);
    if (mine?.status !== 'queued') return;
    const theirs = await wonderTrades.oldestOtherQueued(pubkey);
    if (!theirs) return;

    const rpc = await this.rpcUrl();
    const conn = new Connection(rpc, 'confirmed');
    const escrowKey = this.escrow.publicKey.toBase58();
    const [a, b] = await Promise.all([
      getAssetWithProof(rpc, mine.assetId),
      getAssetWithProof(rpc, theirs.assetId),
    ]);
    if (a.owner !== escrowKey || b.owner !== escrowKey) {
      throw new Error('Escrow custody check failed for a queued card');
    }

    // ONE transaction, two Bubblegum transfers: my card → them, their card → me.
    let sig: string;
    try {
      const tx = new Transaction();
      tx.add(buildBubblegumTransferIx(a, theirs.pubkey));
      tx.add(buildBubblegumTransferIx(b, mine.pubkey));
      const { blockhash, lastValidBlockHeight } = await conn.getLatestBlockhash('confirmed');
      tx.recentBlockhash = blockhash;
      tx.feePayer = this.escrow.publicKey;
      tx.sign(this.escrow);
      sig = await conn.sendRawTransaction(tx.serialize(), { skipPreflight: false });
      await conn.confirmTransaction({ signature: sig, blockhash, lastValidBlockHeight }, 'confirmed');
    } catch (e) {
      // ponytail: two deep proofs can exceed the 1232-byte tx limit — fall back
      // to two sequential transfers (still escrow-signed, briefly non-atomic).
      logger.warn({ err: e }, 'atomic wonder swap failed — falling back to sequential transfers');
      const cfg: CnftEscrowConfig = { connection: conn, escrow: this.escrow, rpcUrl: rpc };
      sig = await transferCnftFromEscrow(cfg, mine.assetId, theirs.pubkey);
      await transferCnftFromEscrow(cfg, theirs.assetId, mine.pubkey);
    }

    await wonderTrades.markMatched({ id: mine.id, matchedWith: theirs.pubkey, receivedAssetId: theirs.assetId, swapSig: sig });
    await wonderTrades.markMatched({ id: theirs.id, matchedWith: mine.pubkey, receivedAssetId: mine.assetId, swapSig: sig });
    // Keep the local asset DB truthful so lobbies/teams see the new owners.
    await assets.updateOwner(mine.assetId, theirs.pubkey).catch(() => {});
    await assets.updateOwner(theirs.assetId, mine.pubkey).catch(() => {});
    this.tell(mine.pubkey, { status: 'matched', receivedAssetId: theirs.assetId, swapSig: sig });
    this.tell(theirs.pubkey, { status: 'matched', receivedAssetId: mine.assetId, swapSig: sig });
    logger.info({ a: mine.pubkey, b: theirs.pubkey, sig }, 'wonder trade swapped');
  }

  /** Leave the queue — escrow returns the card to its owner. */
  async leave(pubkey: string): Promise<void> {
    try {
      if (!this.escrow) return;
      const row = await wonderTrades.activeFor(pubkey);
      if (row?.status !== 'queued') return;
      const rpc = await this.rpcUrl();
      const conn = new Connection(rpc, 'confirmed');
      const sig = await transferCnftFromEscrow({ connection: conn, escrow: this.escrow, rpcUrl: rpc }, row.assetId, pubkey);
      await wonderTrades.markRefunded(row.id, sig);
      this.tell(pubkey, { status: 'refunded', swapSig: sig });
      logger.info({ pubkey, assetId: row.assetId }, 'wonder trade refunded');
    } catch (e) {
      this.tell(pubkey, { status: 'error', message: e instanceof Error ? e.message : 'Refund failed — contact support, your card is in escrow' });
    }
  }
}
