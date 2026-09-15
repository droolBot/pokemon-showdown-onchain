'use client';

import { useState } from 'react';
import { motion } from 'framer-motion';
import type { MechanicModule, MechanicDemoProps } from '../launch/types.js';
import { sv151BackingRatio, type Sv151Vault } from '../launch/launchCard.js';

/**
 * CORE 8 — SV151 as card-backed currency.
 *
 * SV151 itself is backed by a vault of cards; every launch's fees buy more
 * cards into the SV151 vault, so SV151 becomes a card-backed currency. UI:
 * SV151 vault of cards + backing ratio.
 */
const meta = {
  id: 'sv151-card-backed-currency',
  name: 'SV151 card-backed currency',
  description: 'SV151 is backed by a vault of cards; every launch’s fees buy more cards into the SV151 vault.',
  category: 'pairing' as const,
  requiresWallet: true,
};

const INITIAL_VAULT: Sv151Vault = {
  cards: [
    { mint: 'CC-CHARIZARD-PSA9', name: 'Charizard (PSA 9)', valueUsd: 3500 },
    { mint: 'PHY-BLASTOISE-PSA8', name: 'Blastoise (PSA 8)', valueUsd: 1800 },
    { mint: 'CC-PIKACHU-PSA7', name: 'Pikachu (PSA 7)', valueUsd: 900 },
  ],
  vaultValueUsd: 6200,
  sv151Supply: 100_000_000,
};

function Demo({ publicKey, cluster }: MechanicDemoProps) {
  const [vault, setVault] = useState<Sv151Vault>(INITIAL_VAULT);
  const [sv151Mcap, setSv151Mcap] = useState(5_000);
  const ratio = sv151BackingRatio(vault, sv151Mcap);

  const addCard = () => {
    // Each launch's fees buy a card into the SV151 vault.
    const card = { mint: `CC-NEW-${Date.now()}`, name: 'Vaulted card', valueUsd: 500 };
    setVault((v) => ({
      cards: [card, ...v.cards].slice(0, 12),
      vaultValueUsd: v.vaultValueUsd + card.valueUsd,
      sv151Supply: v.sv151Supply,
    }));
  };

  return (
    <div className="ow-mech">
      <header className="ow-mech-head">
        <span className="ow-mech-tag">PAIRING · SV151 VAULT</span>
        <h3>SV151 — card-backed currency</h3>
        <p>SV151 is backed by a vault of real cards. Every launch’s fees buy more cards into the SV151 vault, so SV151 becomes a card-backed currency.</p>
      </header>

      <div className="ow-vault-stats">
        <div className="ow-vault-stat">
          <span>Vault value</span>
          <b>${vault.vaultValueUsd.toLocaleString()}</b>
        </div>
        <div className="ow-vault-stat">
          <span>Cards in vault</span>
          <b>{vault.cards.length}</b>
        </div>
        <div className="ow-vault-stat">
          <span>SV151 mcap</span>
          <b>${sv151Mcap.toLocaleString()}</b>
        </div>
        <div className="ow-vault-stat">
          <span>Backing ratio</span>
          <motion.b key={ratio} initial={{ scale: 1.3 }} animate={{ scale: 1 }} style={{ color: ratio >= 1 ? 'var(--ow-green)' : 'var(--ow-red)' }}>
            {ratio.toFixed(2)}×
          </motion.b>
        </div>
      </div>

      <div className="ow-vault-cards">
        {vault.cards.map((c) => (
          <div key={c.mint} className="ow-card-mini">{c.name} · ${c.valueUsd.toLocaleString()}</div>
        ))}
      </div>

      <label className="ow-field">
        <span>SV151 market cap (USDC)</span>
        <input type="number" value={sv151Mcap} min={1} step={500} onChange={(e) => setSv151Mcap(Number(e.target.value))} />
      </label>

      <div className="ow-mech-actions">
        <button className="ow-btn ow-btn-ghost" onClick={addCard} disabled={!publicKey}>+ Launch fees buy a card into vault</button>
      </div>
      <p className="ow-mech-status">
        {ratio >= 1 ? 'SV151 is over-backed by real cards.' : 'SV151 backing ratio < 1 — more launches needed to fill the vault.'}
      </p>
      <p className="ow-mech-net">cluster: {cluster}</p>
    </div>
  );
}

export const sv151CardBackedCurrency: MechanicModule = { meta, Demo };
