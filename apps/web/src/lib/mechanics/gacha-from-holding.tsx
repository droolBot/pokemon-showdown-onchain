'use client';

import { useState } from 'react';
import { motion } from 'framer-motion';
import type { MechanicModule, MechanicDemoProps } from '../launch/types.js';
import { collectorCryptBrowser, type PackType } from '../gacha/collectorcrypt.js';

/**
 * Mechanic 2 — Gacha-from-holding → REAL Collector Crypt card (Ember Wheel).
 *
 * Holding >= N of the launched token (or SV151) grants a daily spin on the
 * "Ember Wheel". A Switchboard VRF commit/reveal picks the prize tier; the prize
 * is a real Collector Crypt Pokémon-card pack, SV151, or (sourced) original-art
 * reward. UI: a framer-motion spin wheel + eligibility gate.
 */
const meta = {
  id: 'gacha-from-holding',
  name: 'Gacha from holding',
  description: 'Holding >= N of the launched token grants a daily spin for a real Collector Crypt card.',
  category: 'gacha' as const,
  requiresWallet: true,
};

const PRIZES = [
  { label: 'Common pack', weight: 50, kind: 'collector-crypt' as const, packType: 'pokemon_50' as PackType },
  { label: 'Rare pack', weight: 25, kind: 'collector-crypt' as const, packType: 'pokemon_100' as PackType },
  { label: 'Holo pack', weight: 8, kind: 'collector-crypt' as const, packType: 'pokemon_250' as PackType },
  { label: '50k SV151', weight: 17, kind: 'sv151' as const, packType: 'pokemon_50' as PackType },
];

function Demo({ publicKey, cluster }: MechanicDemoProps) {
  const [holdThreshold, setHoldThreshold] = useState(50_000);
  const [holding, setHolding] = useState(0);
  const [spinning, setSpinning] = useState(false);
  const [result, setResult] = useState<string | null>(null);
  const [angle, setAngle] = useState(0);

  const eligible = holding >= holdThreshold;

  const spin = async () => {
    if (!publicKey) return setResult('Connect a wallet first');
    if (!eligible) return setResult(`Hold >= ${holdThreshold} tokens to spin`);
    setSpinning(true);
    setResult(null);
    // Demo: pick a weighted prize (production uses Switchboard commit/reveal).
    const total = PRIZES.reduce((a, p) => a + p.weight, 0);
    let r = Math.random() * total;
    let idx = 0;
    for (let i = 0; i < PRIZES.length; i++) {
      r -= PRIZES[i]!.weight;
      if (r <= 0) { idx = i; break; }
    }
    const prize = PRIZES[idx]!;
    setAngle((a) => a + 360 * 6 + (360 / PRIZES.length) * idx);
    setTimeout(async () => {
      setSpinning(false);
      if (prize.kind === 'collector-crypt') {
        try {
          const res = await collectorCryptBrowser.generatePack(publicKey, prize.packType);
          setResult(`${prize.label} won! Pack memo ${res.memo} — openPack reveals a real card.`);
        } catch (e) {
          setResult(e instanceof Error ? e.message : 'gacha failed');
        }
      } else {
        setResult(`${prize.label} won (SV151 transfer).`);
      }
    }, 1400);
  };

  return (
    <div className="ow-mech">
      <header className="ow-mech-head">
        <span className="ow-mech-tag">GACHA · HOLD</span>
        <h3>Ember Wheel → real card</h3>
        <p>Hold ≥ N of the launched token for a daily spin. Switchboard VRF picks the tier; prizes are real Collector Crypt cards or SV151.</p>
      </header>

      <label className="ow-field">
        <span>Hold threshold (tokens)</span>
        <input type="number" value={holdThreshold} min={0} step={1000} onChange={(e) => setHoldThreshold(Number(e.target.value))} />
      </label>
      <label className="ow-field">
        <span>Your holding (demo)</span>
        <input type="number" value={holding} min={0} step={1000} onChange={(e) => setHolding(Number(e.target.value))} />
      </label>

      <div className="ow-wheel-wrap">
        <motion.div
          className="ow-wheel"
          animate={{ rotate: angle }}
          transition={{ duration: 1.4, ease: 'easeOut' }}
        >
          {PRIZES.map((p, i) => (
            <div
              key={p.label}
              className="ow-wheel-slice"
              style={{ transform: `rotate(${(360 / PRIZES.length) * i}deg)` }}
            >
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
      {result && <p className="ow-mech-status">{result}</p>}
      <p className="ow-mech-net">cluster: {cluster} · eligible: {eligible ? 'yes' : 'no'}</p>
    </div>
  );
}

export const gachaFromHolding: MechanicModule = { meta, Demo };
