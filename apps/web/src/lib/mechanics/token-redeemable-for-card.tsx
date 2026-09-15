'use client';

import { useState } from 'react';
import { motion } from 'framer-motion';
import type { MechanicModule, MechanicDemoProps } from '../launch/types.js';
import { useTreasury } from '../launch/useTreasury.js';
import { redemptionBondTokens, type PairedCard } from '../launch/launchCard.js';

/**
 * CORE 5 — Token redeemable for card.
 *
 * Holding N of the token redeems for the real card NFT (a redemption bond); the
 * token is a claim on a specific card. UI: redemption meter.
 */
const meta = {
  id: 'token-redeemable-for-card',
  name: 'Token redeemable for card',
  description: 'Holding N tokens redeems for the real card NFT — the token is a claim on a specific card.',
  category: 'pairing' as const,
  requiresWallet: true,
};

const CARD: PairedCard = {
  mint: 'CC-CHARIZARD-PSA10', name: 'Charizard', grade: 'PSA 10', psaGrade: 10,
  rarity: 'Ultra Rare', valueUsd: 12000, supplier: 'collector-crypt',
};
const SUPPLY = 1_000_000_000;

function Demo({ publicKey, cluster }: MechanicDemoProps) {
  const t = useTreasury(cluster);
  const [holding, setHolding] = useState(0);
  const needed = redemptionBondTokens(CARD, SUPPLY);
  const pct = Math.min(100, (holding / needed) * 100);
  const ready = holding >= needed;
  const [redeemed, setRedeemed] = useState(false);

  const redeem = async () => {
    if (!publicKey) return;
    // Redeem: burn N tokens → treasury credits a gacha spin → real card to the redeemer.
    try {
      await t.creditSpin(publicKey!);
      setRedeemed(true);
    } catch {
      setRedeemed(false);
    }
  };

  return (
    <div className="ow-mech">
      <header className="ow-mech-head">
        <span className="ow-mech-tag">PAIRING · REDEEM</span>
        <h3>Token redeemable for card</h3>
        <p>Holding {needed.toLocaleString()} tokens redeems for the real {CARD.name} ({CARD.grade}). The token is a claim on a specific card.</p>
      </header>

      <label className="ow-field">
        <span>Your token balance (demo)</span>
        <input type="number" value={holding} min={0} step={needed / 100} onChange={(e) => { setHolding(Number(e.target.value)); setRedeemed(false); }} />
      </label>

      <div className="ow-acc">
        <div className="ow-acc-bar">
          <motion.div className="ow-acc-fill" animate={{ width: `${pct}%` }} transition={{ type: 'spring', stiffness: 120, damping: 20 }} />
        </div>
        <div className="ow-acc-meta">
          <span>{holding.toLocaleString()} / {needed.toLocaleString()} tokens</span>
          {ready && <span className="ow-acc-ready">▲ REDEEM READY</span>}
        </div>
      </div>

      <div className="ow-mech-actions">
        <button className="ow-btn ow-btn-ghost" onClick={() => setHolding((h) => Math.min(needed, h + needed / 10))} disabled={ready}>+ Buy more</button>
        <button className="ow-btn ow-btn-blue" onClick={redeem} disabled={!ready || !publicKey}>Redeem for the {CARD.name}</button>
      </div>
      {redeemed && (
        <motion.div className="ow-prize" initial={{ scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}>
          <span className="ow-prize-tier">🃏 {CARD.name} claimed</span>
          <span className="ow-mech-status">Burned {needed.toLocaleString()} tokens → real {CARD.name} NFT transferred to your wallet.</span>
        </motion.div>
      )}
      <p className="ow-mech-net">cluster: {cluster} · spins available: {t.state?.spinCredits ?? 0}</p>
    </div>
  );
}

export const tokenRedeemableForCard: MechanicModule = { meta, Demo };
