'use client';

import { useState } from 'react';
import { motion } from 'framer-motion';
import type { MechanicModule, MechanicDemoProps } from '../launch/types.js';
import { rarityToCurveParams, type PairedCard } from '../launch/launchCard.js';

/**
 * CORE 4 — Card-rarity-scaled curve.
 *
 * The curve parameters (initial mcap, migration mcap, fee tier) are parameterized
 * by the paired card's rarity/grade. A PSA 10 Charizard launch has different
 * economics than a PSA 5. The card's real-world value shapes the token's launch.
 */
const meta = {
  id: 'card-rarity-scaled-curve',
  name: 'Card-rarity-scaled curve',
  description: 'Curve params (initial mcap, migration mcap, fee) scale with the paired card’s rarity/grade/value.',
  category: 'pairing' as const,
  requiresWallet: true,
};

const SAMPLE: PairedCard[] = [
  { mint: 'CC-CHARIZARD-PSA10', name: 'Charizard', grade: 'PSA 10', psaGrade: 10, rarity: 'Ultra Rare', valueUsd: 12000, supplier: 'collector-crypt' },
  { mint: 'CC-CHARIZARD-PSA7', name: 'Charizard', grade: 'PSA 7', psaGrade: 7, rarity: 'Rare', valueUsd: 1800, supplier: 'collector-crypt' },
  { mint: 'CC-CHARIZARD-PSA5', name: 'Charizard', grade: 'PSA 5', psaGrade: 5, rarity: 'Common', valueUsd: 400, supplier: 'collector-crypt' },
];

function Demo({ publicKey, cluster }: MechanicDemoProps) {
  const [card, setCard] = useState<PairedCard>(SAMPLE[0]!);
  const params = rarityToCurveParams(card);

  return (
    <div className="ow-mech">
      <header className="ow-mech-head">
        <span className="ow-mech-tag">PAIRING · RARITY CURVEVE</span>
        <h3>Card-rarity-scaled curve</h3>
        <p>The paired card’s rarity/grade/value shapes the launch economics. A PSA 10 Charizard launches differently than a PSA 5.</p>
      </header>

      <div className="ow-cards">
        {SAMPLE.map((c) => (
          <button key={c.mint} className={`ow-card-pick ${card.mint === c.mint ? 'sel' : ''}`} onClick={() => setCard(c)}>
            <span className="ow-tier-name">{c.name}</span>
            <span className="ow-tier-std">{c.grade} · {c.rarity}</span>
            <span className="ow-tier-bb">${c.valueUsd.toLocaleString()}</span>
          </button>
        ))}
      </div>

      <motion.div className="ow-prize" key={card.mint} initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}>
        <span className="ow-prize-tier">{card.grade} {card.name} economics</span>
        <div className="ow-launch-addrs">
          <span><b>initial mcap:</b> ${params.initialMarketCap.toLocaleString()} SV151</span>
          <span><b>graduation mcap:</b> ${params.migrationMarketCap.toLocaleString()} SV151</span>
          <span><b>fee:</b> {(params.baseFeeBps ?? 100) / 100}% per swap</span>
        </div>
      </motion.div>

      <p className="ow-mech-net">cluster: {cluster} · card value: ${card.valueUsd.toLocaleString()}</p>
    </div>
  );
}

export const cardRarityScaledCurve: MechanicModule = { meta, Demo };
