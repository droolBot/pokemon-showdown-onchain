'use client';

import { useState } from 'react';
import { motion } from 'framer-motion';
import type { MechanicModule, MechanicDemoProps } from '../launch/types.js';
import { cardPeggedGraduationThresholdUsd, type PairedCard } from '../launch/launchCard.js';

/**
 * CORE 3 — Card-pegged graduation.
 *
 * The migration/graduation event IS the card purchase: the token graduates when
 * enough SV151 has been raised to BUY the target card; graduation = the real
 * card is acquired and awarded. The migration quote threshold is denominated
 * in "card-buy terms." UI: graduation progress = "X SV151 raised → buys the <card>".
 */
const meta = {
  id: 'card-pegged-graduation',
  name: 'Card-pegged graduation',
  description: 'Graduation = the real card is bought. Migration threshold is denominated in card-buy terms.',
  category: 'pairing' as const,
  requiresWallet: true,
};

const CARD: PairedCard = {
  mint: 'CC-CHARIZARD-PSA10', name: 'Charizard', grade: 'PSA 10', psaGrade: 10,
  rarity: 'Ultra Rare', valueUsd: 12000, supplier: 'collector-crypt',
};

function Demo({ publicKey, cluster }: MechanicDemoProps) {
  const [raisedUsd, setRaisedUsd] = useState(0);
  const threshold = cardPeggedGraduationThresholdUsd(CARD);
  const pct = Math.min(100, (raisedUsd / threshold) * 100);
  const graduated = raisedUsd >= threshold;

  return (
    <div className="ow-mech">
      <header className="ow-mech-head">
        <span className="ow-mech-tag">PAIRING · PEGGED GRAD</span>
        <h3>Card-pegged graduation</h3>
        <p>Graduation IS the card purchase. The token graduates when enough SV151 has been raised to buy the target {CARD.name} ({CARD.grade}).</p>
      </header>

      <div className="ow-grad">
        <div className="ow-grad-bar">
          <motion.div className="ow-grad-fill" animate={{ width: `${pct}%` }} transition={{ type: 'spring', stiffness: 120, damping: 20 }} />
        </div>
        <div className="ow-grad-meta">
          <span>${raisedUsd.toLocaleString()} / ${threshold.toLocaleString()} SV151 raised → buys the {CARD.name}</span>
          {graduated && <span className="ow-acc-ready">★ GRADUATED → CARD BOUGHT</span>}
        </div>
      </div>

      <div className="ow-mech-actions">
        <button className="ow-btn ow-btn-ghost" onClick={() => setRaisedUsd((r) => Math.min(threshold * 1.2, r + 1500))} disabled={graduated || !publicKey}>
          + Simulate SV151 raise ($1,500)
        </button>
      </div>
      {graduated && (
        <motion.div className="ow-prize" initial={{ scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}>
          <span className="ow-prize-tier">🃏 {CARD.grade} {CARD.name} acquired</span>
          <span className="ow-mech-status">Graduation triggered the real-card purchase; the {CARD.name} is awarded to the launcher / raffled to early buyers.</span>
        </motion.div>
      )}
      <p className="ow-mech-net">cluster: {cluster} · target card value: ${CARD.valueUsd.toLocaleString()}</p>
    </div>
  );
}

export const cardPeggedGraduation: MechanicModule = { meta, Demo };
