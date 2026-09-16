'use client';

import { useState } from 'react';
import { motion } from 'framer-motion';
import type { MechanicModule, MechanicDemoProps } from '../launch/types.js';
import { useTreasury } from '../launch/useTreasury.js';
import type { SpinResult } from '../launch/treasury.js';

/**
 * Mechanic 2 — Gacha-from-holding → real card from the treasury (Ember Wheel).
 *
 * Holding >= N of the launched token grants a daily spin on the "Ember Wheel".
 * A Switchboard VRF commit/reveal picks the winner; the prize is a real
 * Pokémon card NFT the treasury purchased with the launch's trading fees
 * (tokens → cards). UI: framer-motion spin wheel + eligibility gate.
 */
const meta = {
  id: 'gacha-from-holding',
  name: 'Gacha from holding',
  description: 'Hold >= N tokens for a daily spin; prize is a real card the treasury bought with trading fees.',
  category: 'gacha' as const,
  requiresWallet: true,
};

const TIERS = [
  { label: 'Common card', weight: 50 },
  { label: 'Rare card', weight: 25 },
  { label: 'Holo card', weight: 8 },
  { label: 'Charizard', weight: 17 },
];

function Demo({ publicKey, cluster }: MechanicDemoProps) {
  const t = useTreasury(cluster);
  const [holdThreshold, setHoldThreshold] = useState(50_000);
  const [holding, setHolding] = useState(0);
  const [spinning, setSpinning] = useState(false);
  const [result, setResult] = useState<string | null>(null);
  const [won, setWon] = useState<SpinResult | null>(null);
  const [angle, setAngle] = useState(0);

  const eligible = holding >= holdThreshold;

  const spin = async () => {
    if (!publicKey) return setResult('Connect a wallet first');
    if (!eligible) return setResult(`Hold >= ${holdThreshold} tokens to spin`);
    setSpinning(true);
    setResult(null);
    setWon(null);
    // Demo: pick a weighted tier (production uses Switchboard commit/reveal).
    const total = TIERS.reduce((a, p) => a + p.weight, 0);
    let r = Math.random() * total;
    let idx = 0;
    for (let i = 0; i < TIERS.length; i++) {
      r -= TIERS[i]!.weight;
      if (r <= 0) { idx = i; break; }
    }
    setAngle((a) => a + 360 * 6 + (360 / TIERS.length) * idx);
    setTimeout(async () => {
      setSpinning(false);
      try {
        // Credit a gacha spin → Collector Crypt delivers a random real card via VRF.
        const spinRes = await t.creditSpin(publicKey!);
        setWon(spinRes);
        setResult(`${TIERS[idx]!.label} — Collector Crypt delivered "${spinRes.cardName}" (${spinRes.tier}) to your wallet.`);
      } catch (e) {
        setResult(e instanceof Error ? `${e.message} — buy spins in the treasury first.` : 'draw failed');
      }
    }, 1400);
  };

  return (
    <div className="ow-mech">
      <header className="ow-mech-head">
        <span className="ow-mech-tag">GACHA · HOLD</span>
        <h3>Ember Wheel → real card</h3>
        <p>Hold ≥ N tokens for a daily spin. Switchboard VRF picks the winner; the prize is a real card the treasury bought with the launch's trading fees.</p>
      </header>

      {!publicKey && (
        <p className="ow-empty">Connect a wallet, set a demo holding ≥ the threshold, then spin. The wheel is a demo; production uses Switchboard VRF.</p>
      )}

      <label className="ow-field">
        <span>Hold threshold (tokens)</span>
        <input type="number" value={holdThreshold} min={0} step={1000} onChange={(e) => setHoldThreshold(Number(e.target.value))} />
      </label>
      <label className="ow-field">
        <span>Your holding (demo)</span>
        <input type="number" value={holding} min={0} step={1000} onChange={(e) => setHolding(Number(e.target.value))} />
      </label>

      <div className="ow-wheel-wrap">
        <motion.div className="ow-wheel" animate={{ rotate: angle }} transition={{ duration: 1.4, ease: 'easeOut' }}>
          {TIERS.map((p, i) => (
            <div key={p.label} className="ow-wheel-slice" style={{ transform: `rotate(${(360 / TIERS.length) * i}deg)` }}>
              <span>{p.label}</span>
            </div>
          ))}
        </motion.div>
        <div className="ow-wheel-pivot" />
      </div>

      <div className="ow-mech-actions">
        <button className="ow-btn ow-btn-blue" onClick={spin} disabled={spinning || !eligible || !publicKey}>
          {spinning ? 'Spinning…' : eligible ? 'Spin the wheel' : 'Not eligible'}
        </button>
      </div>
      {won && (
        <motion.div className="ow-prize" initial={{ scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}>
          <span className="ow-prize-tier">✓ {won.cardName}</span>
          <span className="ow-prize-mint">{won.tier} · from {won.supplier}{won.nftMint ? ` · ${won.nftMint}` : ''}</span>
        </motion.div>
      )}
      {result && <p className="ow-mech-status">{result}</p>}
      <p className="ow-mech-net">cluster: {cluster} · spins available: {t.state?.spinCredits ?? 0}</p>
    </div>
  );
}

export const gachaFromHolding: MechanicModule = { meta, Demo };
