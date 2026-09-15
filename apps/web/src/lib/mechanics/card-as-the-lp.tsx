'use client';

import { useState } from 'react';
import { motion } from 'framer-motion';
import type { MechanicModule, MechanicDemoProps } from '../launch/types.js';
import type { PairedCard } from '../launch/launchCard.js';

/**
 * CORE 6 — Card as the LP.
 *
 * The real card NFT is part of the liquidity position; holding the card earns a
 * share of the token's LP fees. The card IS a liquidity receipt. UI: the
 * card shown as an LP receipt with a fee-share meter.
 */
const meta = {
  id: 'card-as-the-lp',
  name: 'Card as the LP',
  description: 'The real card NFT is part of the LP; holding the card earns a share of the token’s LP fees.',
  category: 'pairing' as const,
  requiresWallet: true,
};

const CARD: PairedCard = {
  mint: 'CC-BLASTOISE-PSA9', name: 'Blastoise', grade: 'PSA 9', psaGrade: 9,
  rarity: 'Holo Rare', valueUsd: 2200, supplier: 'collector-crypt',
};

function Demo({ publicKey, cluster }: MechanicDemoProps) {
  const [feeShareBps, setFeeShareBps] = useState(2000); // 20% of LP fees → card holder
  const [staked, setStaked] = useState(false);

  return (
    <div className="ow-mech">
      <header className="ow-mech-head">
        <span className="ow-mech-tag">PAIRING · CARD = LP</span>
        <h3>Card as the LP</h3>
        <p>The real card NFT is part of the liquidity position. Holding the card earns a share of the token’s LP fees — the card IS a liquidity receipt.</p>
      </header>

      <label className="ow-field">
        <span>LP fee share → card holder</span>
        <input type="range" min={500} max={5000} step={100} value={feeShareBps} onChange={(e) => setFeeShareBps(Number(e.target.value))} />
        <small>{feeShareBps / 100}% of LP fees flow to the card holder</small>
      </label>

      <div className="ow-pair-link">
        <div className="ow-pair-node">
          <span className="ow-pair-label">CARD NFT</span>
          <code>{CARD.mint}</code>
          <small>{CARD.name} · {CARD.grade}</small>
        </div>
        <motion.span className="ow-pair-arrow" animate={{ rotate: staked ? [0, 180, 360] : 0 }} transition={{ duration: 1 }}>⇄</motion.span>
        <div className="ow-pair-node">
          <span className="ow-pair-label">LP POSITION</span>
          <code>DAMM v2 LP</code>
          <small>card = liquidity receipt</small>
        </div>
      </div>

      <div className="ow-mech-actions">
        <button className="ow-btn ow-btn-blue" onClick={() => setStaked(true)} disabled={!publicKey || staked}>
          {staked ? 'Card in LP ✓' : 'Stake card into the LP'}
        </button>
      </div>
      {staked && (
        <motion.div className="ow-prize" initial={{ scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}>
          <span className="ow-prize-tier">🃏 {CARD.name} = LP receipt</span>
          <span className="ow-mech-status">The card NFT is escrowed in the LP; its holder earns {feeShareBps / 100}% of ongoing DAMM v2 LP fees forever.</span>
        </motion.div>
      )}
      <p className="ow-mech-net">cluster: {cluster}</p>
    </div>
  );
}

export const cardAsTheLp: MechanicModule = { meta, Demo };
