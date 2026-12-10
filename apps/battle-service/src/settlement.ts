import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { Connection, Keypair, PublicKey } from '@solana/web3.js';
import {
  LedgerSettlementService,
  PgLedgerStore,
  OnChainSettlementService,
  keypairFromSecret,
  type EscrowStore,
  type OnChainCardEscrow,
} from '@battler/settlement';
import type { SettlementProvider, SettlementResult, SettlementOutcome } from '@battler/core';
import { loadServerConfig, clusterForNetwork, logger } from '@battler/server-kit';
import { getEffectiveDasSettings } from '@battler/ingest';
import { assets, matches as matchRepo } from '@battler/repositories';
import { PgEscrowStore, PgCardEscrowStore } from './escrowStore.js';

/**
 * Load the escrow hot-wallet keypair: `ESCROW_SECRET_KEY` env (base58 or JSON
 * array) for prod, else the dev keypair persisted under `.runtime/` for devnet.
 * Returns null when no escrow is configured → on-chain wagers stay disabled.
 */
export function loadEscrowKeypair(): Keypair | null {
  const env = process.env.ESCROW_SECRET_KEY;
  if (env) {
    try { return keypairFromSecret(env); } catch (e) { logger.error({ err: e }, 'bad ESCROW_SECRET_KEY'); return null; }
  }
  for (const p of [resolve(process.cwd(), '.runtime/escrow-devnet.json'), resolve(process.cwd(), '../../.runtime/escrow-devnet.json')]) {
    if (existsSync(p)) {
      try { return Keypair.fromSecretKey(Uint8Array.from(JSON.parse(readFileSync(p, 'utf8')))); } catch { /* ignore */ }
    }
  }
  return null;
}

const escrowKeypair = loadEscrowKeypair();
export const escrowPubkey: string | null = escrowKeypair ? escrowKeypair.publicKey.toBase58() : null;

/**
 * Settlement that follows the active network:
 *  - mock    → off-chain credit ledger ("pokecoins")
 *  - devnet/mainnet → real on-chain SOL escrow payout (custodial)
 * The on-chain path no-ops safely if no deposits were escrowed for the match,
 * so it can never pay out funds that weren't staked.
 */
export class NetworkAwareSettlement implements SettlementProvider {
  private readonly ledger = new LedgerSettlementService(new PgLedgerStore(), loadServerConfig().platformFeeBps);

  async settle(result: SettlementResult): Promise<SettlementOutcome> {
    const cfg = loadServerConfig();
    const eff = await getEffectiveDasSettings();
    const onChain = !!eff.activeRpcUrl;
    const rpcUrl = clusterForNetwork(eff.mode) === 'mainnet-beta' ? eff.heliusRpcUrl : eff.heliusDevnetRpcUrl;
    const match = await matchRepo.getMatch(result.matchId);
    // Real stakes (SOL or a card in escrow) settle on-chain or not at all — a ledger fallback
    // would only pretend to move them.
    const cryptoWager = (match?.wager?.type === 'crypto' && (match.wager.amount ?? 0) > 0) || match?.wager?.type === 'card';

    if (onChain && escrowKeypair && rpcUrl && cfg.treasuryWallet) {
      const cluster = clusterForNetwork(eff.mode);
      const connection = new Connection(rpcUrl, 'confirmed');
      const store: EscrowStore = new PgEscrowStore(cluster);
      // On-chain card (cNFT) escrow: a staked Phygitals card held by escrow is
      // transferred to the winner via Bubblegum at settlement.
      const card: OnChainCardEscrow = {
        cnft: { connection, escrow: escrowKeypair, rpcUrl },
        store: new PgCardEscrowStore(cluster),
      };
      const svc = new OnChainSettlementService(
        { connection, escrow: escrowKeypair, treasury: new PublicKey(cfg.treasuryWallet), feeBps: cfg.platformFeeBps },
        store,
        card,
      );
      try {
        const out = await svc.settle(result);
        // keep the asset DB truthful so lobbies and teams see the card's new owner
        if (out.cardTransferred) await assets.updateOwner(out.cardTransferred.assetId, out.cardTransferred.to).catch(() => {});
        return out;
      } catch (e) {
        logger.error({ err: e, matchId: result.matchId }, 'on-chain settle failed');
        if (cryptoWager) throw e;
      }
    }
    if (cryptoWager && onChain) {
      logger.error({ matchId: result.matchId }, 'crypto match could not settle on-chain — refusing ledger fallback');
      return { matchId: result.matchId, applied: false, alreadySettled: false, feeTaken: 0, ledgerEntries: [] };
    }
    return this.ledger.settle(result);
  }
}
