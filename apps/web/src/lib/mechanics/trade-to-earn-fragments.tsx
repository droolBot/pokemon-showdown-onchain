'use client';

import { useState } from 'react';
import { motion } from 'framer-motion';
import type { MechanicModule, MechanicDemoProps } from '../launch/types.js';
import { useTreasury } from '../launch/useTreasury.js';
import type { SpinResult } from '../launch/treasury.js';

/**
 * Mechanic 8 — Trade-to-earn card fragments → real card from the treasury.
 *
 * Trading volume on the launched DBC pool accrues "card fragments" (off-chain,
 * indexed per wallet). Combine enough fragments to claim a real Pokémon card NFT
 * the treasury purchased with the launch's trading fees (tokens → cards).
 * UI: fragment progress bar + claim.
 */
const meta = {
  id: 'trade-to-earn-fragments',
  name: 'Trade-to-earn fragments',
  description: 'Trading volume accrues card fragments; combine enough to claim a real card the treasury bought with fees.',
  category: 'gacha' as const,
  requiresWallet: true,
};

const FRAGMENTS_PER_CARD = 100;

function Demo({ publicKey, cluster }: MechanicDemoProps) {
  const t = useTreasury(cluster);
  const [fragments, setFragments] = useState(0);
  const [claiming, setClaiming] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [won, setWon] = useState<SpinResult | null>(null);

  const pct = Math.min(100, (fragments / FRAGMENTS_PER_CARD) * 100);
  const ready = fragments >= FRAGMENTS_PER_CARD;

  const trade = () => setFragments((f) => f + 15); // demo: each "swap" = 15 fragments

  const claim = async () => {
    if (!publicKey) return setStatus('Connect a wallet first');
    if (!ready) return setStatus('Not enough fragments');
    setClaiming(true);
    setStatus(null);
    try {
      // Claim a gacha spin (VRF delivers a random real card bought by the launch's fees).
      const spin = await t.creditSpin(publicKey!);
      setWon(spin);
      setStatus(`Claimed "${spin.cardName}" (${spin.tier}) — a gacha spin credited to you.`);
      setFragments((f) => f - FRAGMENTS_PER_CARD);
    } catch (e) {
      setStatus(e instanceof Error ? `${e.message} — fund the treasury first.` : 'claim failed');
    } finally {
      setClaiming(false);
    }
  };

  return (
    <div className="ow-mech">
      <header className="ow-mech-head">
        <span className="ow-mech-tag">TRADE · FRAGMENTS</span>
        <h3>Trade-to-earn card fragments</h3>
        <p>Each swap on the launched pool earns card fragments. Combine {FRAGMENTS_PER_CARD} to claim a real Pokémon card the treasury bought with the launch's fees.</p>
      </header>

      {!publicKey && (
        <p className="ow-empty">Connect a wallet, then simulate swaps to earn fragments. Claim spends a treasury gacha spin.</p>
      )}

      <div className="ow-acc">
        <div className="ow-acc-bar">
          <motion.div className="ow-acc-fill" animate={{ width: `${pct}%` }} transition={{ type: 'spring', stiffness: 120, damping: 20 }} />
        </div>
        <div className="ow-acc-meta">
          <span> Fragments: {fragments} / {FRAGMENTS_PER_CARD}</span>
          {ready && <span className="ow-acc-ready">▲ CLAIM READY</span>}
        </div>
      </div>

      <div className="ow-mech-actions">
        <button className="ow-btn ow-btn-ghost" onClick={trade} disabled={ready}>Swap (+15 fragments)</button>
        <button className="ow-btn ow-btn-blue" onClick={claim} disabled={!ready || claiming || !publicKey}>
          {claiming ? 'Claiming…' : 'Claim a real card'}
        </button>
      </div>
      {won && (
        <motion.div className="ow-prize" initial={{ scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}>
          <span className="ow-prize-tier">✓ {won.cardName}</span>
          <span className="ow-prize-mint">{won.tier} · from {won.supplier}{won.nftMint ? ` · ${won.nftMint}` : ''}</span>
        </motion.div>
      )}
      {status && <p className="ow-mech-status">{status}</p>}
      <p className="ow-mech-net">cluster: {cluster} · spins available: {t.state?.spinCredits ?? 0}</p>
    </div>
  );
}

export const tradeToEarnFragments: MechanicModule = { meta, Demo };
