'use client';

import { useState } from 'react';
import { motion } from 'framer-motion';
import type { MechanicModule, MechanicDemoProps } from '../launch/types.js';
import { useTreasury } from '../launch/useTreasury.js';
import { rarityToCurveParams, type PairedCard } from '../launch/launchCard.js';

/**
 * CORE 7 — Fractional card via token.
 *
 * Launching a token = fractionalizing a vaulted real card into an SV151-paired
 * token. The launchpad is a real-card fractionalization engine. UI:
 * "fractionalize this card → launch."
 */
const meta = {
  id: 'fractional-card-via-token',
  name: 'Fractional card via token',
  description: 'Launching a token = fractionalizing a vaulted real card into an SV151-paired token.',
  category: 'pairing' as const,
  requiresWallet: true,
};

const SAMPLE: PairedCard[] = [
  { mint: 'CC-CHARIZARD-PSA10', name: 'Charizard', grade: 'PSA 10', psaGrade: 10, rarity: 'Ultra Rare', valueUsd: 12000, supplier: 'collector-crypt' },
  { mint: 'PHY-BLASTOISE-PSA8', name: 'Blastoise', grade: 'PSA 8', psaGrade: 8, rarity: 'Rare', valueUsd: 1800, supplier: 'phygitals' },
];

function Demo({ publicKey, cluster }: MechanicDemoProps) {
  const t = useTreasury(cluster);
  const [card, setCard] = useState<PairedCard | null>(null);
  const [fractions, setFractions] = useState(1_000_000_000);
  const [vaulted, setVaulted] = useState(false);
  const [launched, setLaunched] = useState(false);
  const params = card ? rarityToCurveParams(card) : null;

  const vault = async () => {
    if (!publicKey || !card) return;
    // Vault the card into the treasury escrow (optional manual prize path).
    await t.buyMarketplaceCard({ supplier: card.supplier === 'phygitals' ? 'tensor' : 'magic-eden', mint: card.mint, name: card.name, priceUsd: card.valueUsd }).catch(() => undefined);
    setVaulted(true);
  };

  const launch = () => {
    if (!vaulted) return;
    setLaunched(true);
  };

  return (
    <div className="ow-mech">
      <header className="ow-mech-head">
        <span className="ow-mech-tag">PAIRING · FRACTIONAL</span>
        <h3>Fractional card via token</h3>
        <p>Launching a token = fractionalizing a vaulted real card into an SV151-paired token. The launchpad is a real-card fractionalization engine.</p>
      </header>

      <div className="ow-cards">
        {SAMPLE.map((c) => (
          <button key={c.mint} className={`ow-card-pick ${card?.mint === c.mint ? 'sel' : ''}`} onClick={() => { setCard(c); setVaulted(false); setLaunched(false); }}>
            <span className="ow-tier-name">{c.name}</span>
            <span className="ow-tier-std">{c.grade} · ${c.valueUsd.toLocaleString()}</span>
          </button>
        ))}
      </div>

      <label className="ow-field">
        <span>Fractions (token supply)</span>
        <input type="number" value={fractions} min={1} step={1_000_000} onChange={(e) => setFractions(Number(e.target.value))} />
        <small>Each token = {card ? (card.valueUsd / fractions).toFixed(6) : '—'} USDC of the card</small>
      </label>

      <div className="ow-mech-actions">
        <button className="ow-btn ow-btn-ghost" onClick={vault} disabled={!card || !publicKey || vaulted}>{vaulted ? 'Vaulted ✓' : '1. Vault card'}</button>
        <button className="ow-btn ow-btn-red" onClick={launch} disabled={!vaulted || launched}>{launched ? 'Launched ✓' : '2. Fractionalize → launch'}</button>
      </div>

      {launched && card && params && (
        <motion.div className="ow-prize" initial={{ scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}>
          <span className="ow-prize-tier">🃏 {card.name} fractionalized</span>
          <div className="ow-launch-addrs">
            <span><b>fractions:</b> {fractions.toLocaleString()} tokens</span>
            <span><b>per token:</b> {(card.valueUsd / fractions).toFixed(6)} USDC</span>
            <span><b>initial mcap:</b> ${params.initialMarketCap.toLocaleString()} SV151</span>
            <span><b>graduation mcap:</b> ${params.migrationMarketCap.toLocaleString()} SV151</span>
          </div>
        </motion.div>
      )}
      <p className="ow-mech-net">cluster: {cluster}</p>
    </div>
  );
}

export const fractionalCardViaToken: MechanicModule = { meta, Demo };
