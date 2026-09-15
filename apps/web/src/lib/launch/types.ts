/**
 * Shared launch types — what every mechanic module exports and consumes.
 *
 * Each mechanic is a self-contained TSX module under `lib/mechanics/` that
 * exports a `MechanicModule` (metadata + a React `Demo` component). The registry
 * imports them all; `MechanicSelector` lets the user switch between them on the
 * `/launch` page; each is independently demoable.
 */
import type { ComponentType } from 'react';

export type MechanicCategory = 'gacha' | 'graduation' | 'gate' | 'paired' | 'raffle' | 'pairing';

export interface MechanicMeta {
  /** Stable id used in the registry + URL state. */
  id: string;
  /** Display name. */
  name: string;
  /** One-line description. */
  description: string;
  category: MechanicCategory;
  /** Whether this mechanic needs a connected wallet to demo. */
  requiresWallet: boolean;
}

/** Props every mechanic Demo component receives. */
export interface MechanicDemoProps {
  /** Connected wallet pubkey (null if not connected). */
  publicKey: string | null;
  /** Send a transaction through the wallet adapter. */
  sendTransaction: (tx: unknown, connection: unknown) => Promise<string>;
  /** Current cluster. */
  cluster: 'mainnet-beta' | 'devnet';
}

export interface MechanicModule {
  meta: MechanicMeta;
  /** Self-contained, independently-demoable UI for this mechanic. */
  Demo: ComponentType<MechanicDemoProps>;
}

/** The id of the default mechanic shown on first load. */
export const DEFAULT_MECHANIC_ID = 'gacha-from-fees';
