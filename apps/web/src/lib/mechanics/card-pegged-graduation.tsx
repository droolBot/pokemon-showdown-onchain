'use client';

import { useState } from 'react';
import { motion } from 'framer-motion';
import type { MechanicModule, MechanicDemoProps } from '../launch/types.js';
import { cardPeggedGraduationThresholdUsd, type PairedCard, DEMO_GRADED_CARDS } from '../launch/launchCard.js';

/**
 * Card-pegged graduation — migration happens when enough SV151 is raised to buy
 * the target card. Threshold is denominated in card-buy terms.
 */
const meta = {
  id: 'card-pegged-graduation',
  name: 'Card-pegged graduation',
  description: 'Graduation = the real card is bought. Migration threshold is denominated in card-buy terms.',
  category: 'pairing' as const,
  requiresWallet: true,
};

function Demo({ publicKey, cluster }: MechanicDemoProps) {
  const [card, setCard] = useState<PairedCard>(DEMO_GRADED_CARDS[0]!);
  const [raisedUsd, setRaisedUsd] = useState(0);
  const threshold = cardPeggedGraduationThresholdUsd(card);
  const pct = Math.min(100, (raisedUsd / threshold) * 100);
  const graduated = raisedUsd >= threshold;

  return (
    <div className="ow-mech">
      <header className="ow-mech-head">
        <span className="ow-mech-tag">PAIRING · PEGGED GRAD</span>
        <h3>Card-pegged graduation</h3>
        <p>Graduation IS the card purchase. The token graduates when enough SV151 has been raised to buy the target {card.name} ({card.grade}).</p>
      </header>

      {!publicKey && (
        <p className="ow-empty">Connect a wallet to simulate raises toward the card-buy threshold.</p>
      )}

      <div className="ow-cards">
        {DEMO_GRADED_CARDS.map((c) => (
          <button key={c.mint} className={`ow-card-pick ${card.mint === c.mint ? 'sel' : ''}`} onClick={() => { setCard(c); setRaisedUsd(0); }}>
            {c.image && <img src={c.image} alt={c.name} />}
            <span className="ow-tier-name">{c.name}</span>
            <span className="ow-tier-std">{c.grade} · ${c.valueUsd.toLocaleString()}</span>
          </button>
        ))}
      </div>

      <div className="ow-grad">
        <div className="ow-grad-bar">
          <motion.div className="ow-grad-fill" animate={{ width: `${pct}%` }} transition={{ type: 'spring', stiffness: 120, damping: 20 }} />
        </div>
        <div className="ow-grad-meta">
          <span>${raisedUsd.toLocaleString()} / ${threshold.toLocaleString()} SV151 raised → buys the {card.name}</span>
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
          <span className="ow-prize-tier">🃏 {card.grade} {card.name} acquired</span>
          <span className="ow-mech-status">Graduation triggered the real-card purchase; the {card.name} is awarded to the launcher / raffled to early buyers.</span>
        </motion.div>
      )}
      <p className="ow-mech-net">cluster: {cluster} · target card value: ${card.valueUsd.toLocaleString()}</p>
    </div>
  );
}

export const cardPeggedGraduation: MechanicModule = { meta, Demo };
