'use client';

import type { WagerTerms } from '@battler/core';
import type { AssetsResponse } from '@/lib/api';
import { Icon } from '@/components/Icon';

export const short = (k: string) => (k === 'BOT' ? 'Bot' : `${k.slice(0, 4)}…${k.slice(-4)}`);

/** Format crypto wager base units for display (lamports on-chain, credits in mock). */
export function formatCryptoWager(amount: number, onChain: boolean, currency = 'SOL'): string {
  if (onChain) {
    const ui = amount / 1_000_000_000;
    const digits = ui < 0.01 ? 4 : 3;
    return `${ui.toLocaleString(undefined, { maximumFractionDigits: digits })} ${currency}`;
  }
  return `${amount.toLocaleString()} PokéCoin`;
}

export function wagerLabel(
  w: WagerTerms,
  assets: AssetsResponse | null,
  onChain = false,
  currency = 'SOL',
): string {
  if (w.type === 'crypto') return formatCryptoWager(w.amount ?? 0, onChain, currency);
  if (w.type === 'card') {
    const c = assets?.cards.find((x) => x.assetId === w.assetId);
    return c?.speciesId ? c.speciesId : c?.cardName ?? 'a staked card';
  }
  return 'Friendly — no stake';
}

export function WagerChip({
  w,
  assets,
  onChain = false,
  currency = 'SOL',
}: {
  w: WagerTerms;
  assets: AssetsResponse | null;
  onChain?: boolean;
  currency?: string;
}) {
  return (
    <span
      className={`wager-chip ${w.type}`}
      style={{ textTransform: w.type === 'card' ? 'capitalize' : undefined }}
    >
      {w.type === 'crypto' && <span className="coin" />}
      {w.type === 'card' && <Icon name="cards" size={15} />}
      {w.type === 'none' && <Icon name="handshake" size={15} />}
      {wagerLabel(w, assets, onChain, currency)}
    </span>
  );
}
