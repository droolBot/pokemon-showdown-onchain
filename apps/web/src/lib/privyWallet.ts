import {
  BaseSignerWalletAdapter,
  WalletNotConnectedError,
  WalletNotReadyError,
  WalletReadyState,
  WalletSignTransactionError,
  isVersionedTransaction,
  type WalletName,
} from '@solana/wallet-adapter-base';
import { PublicKey, Transaction, VersionedTransaction } from '@solana/web3.js';

export const PrivyWalletName = 'Privy' as WalletName<'Privy'>;

/** The Privy wallet (embedded, or one Privy connected) that holds the signed-in user's session. */
export interface PrivySigner {
  address: string;
  /** Sign serialized transaction bytes; returns the signed bytes. */
  sign: (tx: Uint8Array) => Promise<Uint8Array>;
}

const ICON =
  'data:image/svg+xml;base64,' +
  btoa('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="8" fill="#c8351d"/><circle cx="16" cy="16" r="7" fill="#f8f4ec"/></svg>');

/**
 * A wallet-adapter wallet backed by the user's Privy wallet, so every `useWallet()` caller
 * (wager deposits, market buys, listings, the launchpad) signs with it unchanged. Only "ready"
 * while the Privy bridge (PrivyLogin.tsx) has handed it a signer for the session's wallet.
 */
export class PrivyWalletAdapter extends BaseSignerWalletAdapter {
  name = PrivyWalletName;
  url = 'https://privy.io';
  icon = ICON;
  readonly supportedTransactionVersions = new Set(['legacy', 0] as const);
  private signer: PrivySigner | null = null;
  private pk: PublicKey | null = null;

  get publicKey() {
    return this.pk;
  }
  get connecting() {
    return false;
  }
  get readyState() {
    return this.signer ? WalletReadyState.Installed : WalletReadyState.NotDetected;
  }

  /** Called by the bridge whenever Privy's wallet for the session appears, changes or goes away. */
  setSigner(signer: PrivySigner | null) {
    const was = this.readyState;
    this.signer = signer;
    if (this.pk && this.pk.toBase58() !== signer?.address) {
      this.pk = null;
      this.emit('disconnect');
    }
    if (this.readyState !== was) this.emit('readyStateChange', this.readyState);
  }

  async connect() {
    if (!this.signer) throw new WalletNotReadyError();
    this.pk = new PublicKey(this.signer.address);
    this.emit('connect', this.pk);
  }

  async disconnect() {
    if (!this.pk) return;
    this.pk = null;
    this.emit('disconnect');
  }

  async signTransaction<T extends Transaction | VersionedTransaction>(tx: T): Promise<T> {
    if (!this.signer || !this.pk) throw new WalletNotConnectedError();
    try {
      // keep any signature already on it (the vault's half of a market buy)
      const bytes = isVersionedTransaction(tx) ? tx.serialize() : tx.serialize({ requireAllSignatures: false, verifySignatures: false });
      const signed = await this.signer.sign(new Uint8Array(bytes));
      return (isVersionedTransaction(tx) ? VersionedTransaction.deserialize(signed) : Transaction.from(signed)) as T;
    } catch (e) {
      const m = e instanceof Error ? e.message : String(e);
      // callers match "user rejected" to tell a closed prompt from a failure
      throw new WalletSignTransactionError(/exit|close|cancel|reject|denied/i.test(m) ? 'User rejected the request.' : m, e);
    }
  }
}

export const privyWallet = new PrivyWalletAdapter();
