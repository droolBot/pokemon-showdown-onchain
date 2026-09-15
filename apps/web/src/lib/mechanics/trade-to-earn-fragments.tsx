'use client';

import { useState } from 'react';
import { motion } from 'framer-motion';
import type { MechanicModule, MechanicDemoProps } from '../launch/types.js';
import { collectorCryptBrowser, type PackType } from '../gacha/collectorcrypt.js';

/**
 * Mechanic 8 — Trade-to-earn card fragments.
 *
 * Trading volume on the launched DBC pool accrues "card fragments" (off-chain,
 * indexed per wallet). Combine enough fragments to claim a real Collector Crypt
 * Pokémon card NFT. UI: fragment progress bar + claim.
 */
const meta = {
  id: 'trade-to-earn-fragments',
  name: 'Trade-to-earn fragments',
  description: 'Trading volume accrues card fragments; combine enough to claim a real Collector Crypt Pokémon card NFT.',
  category: 'gacha' as const,
  requiresWallet: true,
};

const FRAGMENTS_PER_PACK: Record<PackType, number> = {
  pokemon_50: 100,
  pokemon_100: 200,
  pokemon_250: 500,
};

function Demo({ publicKey, cluster }: MechanicDemoProps) {
  const [fragments, setFragments] = useState(0);
  const [packType, setPackType] = useState<PackType>('pokemon_50');
  const [claiming, setClaiming] = useState(false);
  const [status, setStatus] = useState<string | null>(null);

  const needed = FRAGMENTS_PER_PACK[packType];
  const pct = Math.min(100, (fragments / needed) * 100);
  const ready = fragments >= needed;

  const trade = () => setFragments((f) => f + 15); // demo: each "swap" = 15 fragments

  const claim = async () => {
    if (!publicKey) return setStatus('Connect a wallet first');
    if (!ready) return setStatus('Not enough fragments');
    setClaiming(true);
    setStatus(null);
    try {
      const res = await collectorCryptBrowser.generatePack(publicKey, packType);
      setStatus(`Claimed a real card pack (memo ${res.memo}). openPack reveals the card.`);
      setFragments((f) => f - needed);
    } catch (e) {
      setStatus(e instanceof Error ? e.message : 'claim failed');
    } finally {
      setClaiming(false);
    }
  };

  return (
    <div className="ow-mech">
      <header className="ow-mech-head">
        <span className="ow-mech-tag">TRADE · FRAGMENTS</span>
        <h3>Trade-to-earn card fragments</h3>
        <p>Each swap on the launched pool earns card fragments. Combine enough to claim a real Collector Crypt Pokémon card NFT.</p>
      </header>

      <label className="ow-field">
        <span>Claim target</span>
        <select value={packType} onChange={(e) => setPackType(e.target.value as PackType)}>
          <option value="pokemon_50">$50 pack ({FRAGMENTS_PER_PACK.pokemon_50} fragments)</option>
          <option value="pokemon_100">$100 pack ({FRAGMENTS_PER_PACK.pokemon_100} fragments)</option>
          <option value="pokemon_250">$250 pack ({FRAGMENTS_PER_PACK.pokemon_250} fragments)</option>
        </select>
      </label>

      <div className="ow-acc">
        <div className="ow-acc-bar">
          <motion.div className="ow-acc-fill" animate={{ width: `${pct}%` }} transition={{ type: 'spring', stiffness: 120, damping: 20 }} />
        </div>
        <div className="ow-acc-meta">
          <span> Fragments: {fragments} / {needed}</span>
          {ready && <span className="ow-acc-ready">▲ CLAIM READY</span>}
        </div>
      </div>

      <div className="ow-mech-actions">
        <button className="ow-btn ow-btn-ghost" onClick={trade} disabled={ready}>Swap (+15 fragments)</button>
        <button className="ow-btn ow-btn-blue" onClick={claim} disabled={!ready || claiming || !publicKey}>
          {claiming ? 'Claiming…' : 'Claim a real card'}
        </button>
      </div>
      {status && <p className="ow-mech-status">{status}</p>}
      <p className="ow-mech-net">cluster: {cluster}</p>
    </div>
  );
}

export const tradeToEarnFragments: MechanicModule = { meta, Demo };
