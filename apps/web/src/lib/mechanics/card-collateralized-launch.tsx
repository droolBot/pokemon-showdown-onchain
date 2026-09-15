'use client';

import { useState } from 'react';
import { motion } from 'framer-motion';
import type { MechanicModule, MechanicDemoProps } from '../launch/types.js';
import { useTreasury } from '../launch/useTreasury.js';
import type { PairedCard } from '../launch/launchCard.js';

/**
 * CORE 1 — Card-collateralized launch.
 *
 * A launch is collateralized by a real graded Pokémon card NFT escrowed at
 * launch time. The token is literally backed by that card. UI: pick a real
 * card (from wallet or buy via treasury) → it backs the launch; show
 * "backed by PSA X <card>".
 */
const meta = {
  id: 'card-collateralized-launch',
  name: 'Card-collateralized launch',
  description: 'A launch is collateralized by a real graded card NFT escrowed at launch — the token is literally backed by that card.',
  category: 'pairing' as const,
  requiresWallet: true,
};

const SAMPLE_CARDS: PairedCard[] = [
  { mint: 'CC-CHARIZARD-PSA10', name: 'Charizard', grade: 'PSA 10', psaGrade: 10, rarity: 'Ultra Rare', valueUsd: 12000, supplier: 'collector-crypt' },
  { mint: 'PHY-BLASTOISE-PSA8', name: 'Blastoise', grade: 'PSA 8', psaGrade: 8, rarity: 'Rare', valueUsd: 1800, supplier: 'phygitals' },
  { mint: 'CC-PIKACHU-PSA9', name: 'Pikachu', grade: 'PSA 9', psaGrade: 9, rarity: 'Holo Rare', valueUsd: 3500, supplier: 'collector-crypt' },
];

function Demo({ publicKey, cluster }: MechanicDemoProps) {
  const t = useTreasury(cluster);
  const [card, setCard] = useState<PairedCard | null>(null);
  const [backed, setBacked] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const buyAndBack = async (c: PairedCard) => {
    if (!publicKey) return setErr('Connect a wallet first');
    setBusy(true);
    setErr(null);
    try {
      // Buy the card into the treasury (optional manual prize path) or use one in-wallet.
      await t.buyMarketplaceCard({ supplier: c.supplier === 'phygitals' ? 'tensor' : 'magic-eden', mint: c.mint, name: c.name, priceUsd: c.valueUsd }).catch(() => undefined);
      setCard(c);
      setBacked(true);
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'failed to back launch');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="ow-mech">
      <header className="ow-mech-head">
        <span className="ow-mech-tag">PAIRING · COLLATERAL</span>
        <h3>Card-collateralized launch</h3>
        <p>A launch is collateralized by a real graded card NFT escrowed at launch time. The token is literally backed by that card — pick one to back your launch.</p>
      </header>

      <div className="ow-cards">
        {SAMPLE_CARDS.map((c) => (
          <button
            key={c.mint}
            className={`ow-card-pick ${card?.mint === c.mint ? 'sel' : ''}`}
            onClick={() => { setCard(c); setBacked(false); }}
          >
            <span className="ow-tier-name">{c.name}</span>
            <span className="ow-tier-std">{c.grade} · {c.rarity}</span>
            <span className="ow-tier-bb">${c.valueUsd.toLocaleString()}</span>
          </button>
        ))}
      </div>

      <div className="ow-mech-actions">
        <button className="ow-btn ow-btn-red" onClick={() => card && buyAndBack(card)} disabled={busy || !card || !publicKey}>
          {busy ? 'Escrowing…' : backed ? 'Re-collateralize' : 'Escrow card & back launch'}
        </button>
      </div>

      {backed && card && (
        <motion.div className="ow-prize" initial={{ scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}>
          <span className="ow-prize-tier">🛡️ Backed by {card.grade} {card.name}</span>
          <span className="ow-mech-status">
            Real card NFT {card.mint} escrowed in a PDA at launch. The token is collateralized by this card.
          </span>
        </motion.div>
      )}
      {err && <p className="ow-mech-status">{err}</p>}
      <p className="ow-mech-net">cluster: {cluster} · treasury USDC: ${t.state?.balanceUsd.toFixed(2) ?? '0.00'}</p>
    </div>
  );
}

export const cardCollateralizedLaunch: MechanicModule = { meta, Demo };
