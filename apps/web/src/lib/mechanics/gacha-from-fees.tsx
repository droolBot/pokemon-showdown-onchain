'use client';

import { useState } from 'react';
import { motion } from 'framer-motion';
import type { MechanicModule, MechanicDemoProps } from '../launch/types.js';
import { collectorCryptBrowser, type PackType } from '../gacha/collectorcrypt.js';

/**
 * Mechanic 1 — Gacha-from-fees → REAL Collector Crypt card.
 *
 * A % of the DBC creator-side trading fee is accrued in a "gacha fund". When the
 * accrued fees cross a pack price, a real Collector Crypt Pokémon-card pack is
 * auto-pulled and credited to the launcher (or a random holder). UI: a
 * fee-accumulator bar + a "pull ready" badge.
 */
const meta = {
  id: 'gacha-from-fees',
  name: 'Gacha from fees',
  description: '% of DBC creator fee funds a real Collector Crypt card pull to the launcher / random buyer.',
  category: 'gacha' as const,
  requiresWallet: true,
};

const PACK_PRICE_USDC: Record<PackType, number> = {
  pokemon_50: 50,
  pokemon_100: 100,
  pokemon_250: 250,
};

function Demo({ publicKey, cluster }: MechanicDemoProps) {
  const [feeBps, setFeeBps] = useState(1000); // 10% of creator fee → gacha
  const [accrued, setAccrued] = useState(0);
  const [packType, setPackType] = useState<PackType>('pokemon_50');
  const [status, setStatus] = useState<string | null>(null);
  const [pulling, setPulling] = useState(false);

  const price = PACK_PRICE_USDC[packType];
  const ready = accrued >= price;
  const pct = Math.min(100, (accrued / price) * 100);

  // Simulate fees accruing from swap volume (demo). In production this reads the
  // on-chain creator-fee accumulator for the launched pool.
  const accrue = () => setAccrued((a) => a + 12.5);

  const pull = async () => {
    if (!publicKey) return setStatus('Connect a wallet first');
    if (!ready) return setStatus('Not enough accrued fees yet');
    setPulling(true);
    setStatus(null);
    try {
      const res = await collectorCryptBrowser.generatePack(publicKey, packType);
      setStatus(`Pack generated (memo ${res.memo}). Player signs the USDC transfer, then openPack reveals a real card.`);
      setAccrued((a) => a - price);
    } catch (e) {
      setStatus(e instanceof Error ? e.message : 'pull failed');
    } finally {
      setPulling(false);
    }
  };

  return (
    <div className="ow-mech">
      <header className="ow-mech-head">
        <span className="ow-mech-tag">GACHA · FEES</span>
        <h3>Fee accumulator → real card</h3>
        <p>
          Route <b>{feeBps / 100}%</b> of the DBC creator-side fee into a gacha fund. When it crosses a
          pack price, auto-pull a <b>real Collector Crypt Pokémon card</b> for the launcher (or a random holder).
        </p>
      </header>

      <label className="ow-field">
        <span>Creator-fee share → gacha fund</span>
        <input
          type="range"
          min={100}
          max={5000}
          step={100}
          value={feeBps}
          onChange={(e) => setFeeBps(Number(e.target.value))}
        />
        <small>{feeBps / 100}% of creator fee</small>
      </label>

      <label className="ow-field">
        <span>Pack type</span>
        <select value={packType} onChange={(e) => setPackType(e.target.value as PackType)}>
          <option value="pokemon_50">$50 pack</option>
          <option value="pokemon_100">$100 pack</option>
          <option value="pokemon_250">$250 pack</option>
        </select>
      </label>

      <div className="ow-acc">
        <div className="ow-acc-bar">
          <motion.div
            className="ow-acc-fill"
            animate={{ width: `${pct}%` }}
            transition={{ type: 'spring', stiffness: 120, damping: 20 }}
          />
        </div>
        <div className="ow-acc-meta">
          <span>Accrued: ${accrued.toFixed(2)} / ${price}</span>
          {ready && <span className="ow-acc-ready">▲ PULL READY</span>}
        </div>
      </div>

      <div className="ow-mech-actions">
        <button className="ow-btn ow-btn-ghost" onClick={accrue} disabled={ready}>
          Simulate swap fees (+$12.50)
        </button>
        <button className="ow-btn ow-btn-blue" onClick={pull} disabled={!ready || pulling || !publicKey}>
          {pulling ? 'Pulling…' : 'Pull a real card'}
        </button>
      </div>
      {status && <p className="ow-mech-status">{status}</p>}
      <p className="ow-mech-net">cluster: {cluster}</p>
    </div>
  );
}

export const gachaFromFees: MechanicModule = { meta, Demo };
