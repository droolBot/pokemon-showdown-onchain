'use client';

import { useState } from 'react';
import { motion } from 'framer-motion';
import type { MechanicModule, MechanicDemoProps } from '../launch/types.js';
import { useTreasury } from '../launch/useTreasury.js';
import type { SpinResult } from '../launch/treasury.js';

/**
 * Mechanic 3 — Collector Crypt direct (treasury-funded gacha spin).
 *
 * The launch's trading fees buy gacha spins (Collector Crypt packs) in the
 * treasury. This mechanic credits a spin to a user and fulfills it: openPack
 * (server VRF roll) → one randomized real graded-card NFT is transferred to
 * the winner's wallet. Value flows tokens → cards: the treasury's fees buy
 * the spin; the winner receives a random real card via provable VRF.
 */
const meta = {
  id: 'collector-crypt-direct',
  name: 'Collector Crypt direct',
  description: 'Treasury buys a gacha spin with fees; openPack (VRF) delivers a random real card to the winner.',
  category: 'gacha' as const,
  requiresWallet: true,
};

function Demo({ publicKey, cluster }: MechanicDemoProps) {
  const t = useTreasury(cluster);
  const [packType, setPackType] = useState<'pokemon_50' | 'pokemon_100' | 'pokemon_250'>('pokemon_50');
  const [busy, setBusy] = useState(false);
  const [won, setWon] = useState<SpinResult | null>(null);
  const [log, setLog] = useState<string[]>([]);

  const push = (s: string) => setLog((l) => [...l, s]);

  const buySpins = async () => {
    if (!publicKey) return push('Connect a wallet first');
    setBusy(true);
    try {
      await t.buySpins(packType, 1);
      push(`Treasury bought 1 ${packType} gacha spin (funded by trading fees).`);
    } catch (e) {
      push(e instanceof Error ? `${e.message} — accrue revenue + swap first.` : 'buy failed');
    } finally {
      setBusy(false);
    }
  };

  const creditSpin = async () => {
    if (!publicKey) return push('Connect a wallet first');
    setBusy(true);
    try {
      const res = await t.creditSpin(publicKey!);
      setWon(res);
      push(`openPack → VRF roll → "${res.cardName}" (${res.tier}) delivered to your wallet${res.nftMint ? ` · ${res.nftMint}` : ''}.`);
    } catch (e) {
      push(e instanceof Error ? `${e.message} — buy a spin first.` : 'credit failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="ow-mech">
      <header className="ow-mech-head">
        <span className="ow-mech-tag">GACHA · DIRECT</span>
        <h3>Collector Crypt — treasury-funded spin</h3>
        <p>The treasury buys gacha spins with the launch's fees; crediting a spin fulfills it via openPack (VRF) → a random real card to the winner. The <code>x-api-key</code> is server-side.</p>
      </header>

      {!publicKey && (
        <p className="ow-empty">Connect a wallet. Buying a spin needs COLLECTORCRYPT_API_KEY on the server (or the in-memory treasury demo). Empty key → 503 from /api/gacha.</p>
      )}

      <label className="ow-field">
        <span>Pack tier</span>
        <select value={packType} onChange={(e) => setPackType(e.target.value as typeof packType)}>
          <option value="pokemon_50">$50 pack</option>
          <option value="pokemon_100">$100 pack</option>
          <option value="pokemon_250">$250 pack</option>
        </select>
      </label>

      <ol className="ow-steps-flow">
        <li className={(t.state?.spinCredits ?? 0) > 0 || won ? 'on' : ''}>
          <button className="ow-btn ow-btn-ghost" onClick={buySpins} disabled={busy || !publicKey}>1. Treasury buys a spin</button>
        </li>
        <li className={won ? 'on' : ''}>
          <button className="ow-btn ow-btn-ghost" onClick={creditSpin} disabled={busy || !publicKey}>2. openPack (VRF) → real card</button>
        </li>
      </ol>

      {log.length === 0 && (
        <p className="ow-empty">No pack activity yet. Buy a spin, then open it. If the API key is missing, the treasury demo still tracks spin credits.</p>
      )}

      {won && (
        <motion.div className="ow-prize" initial={{ scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}>
          <span className="ow-prize-tier">{won.tier}</span>
          <span className="ow-prize-mint">{won.cardName}{won.nftMint ? ` · ${won.nftMint}` : ''}</span>
        </motion.div>
      )}

      {log.length > 0 && (
        <ul className="ow-log">
          {log.map((l, i) => <li key={i}>{l}</li>)}
        </ul>
      )}
      <p className="ow-mech-net">cluster: {cluster} · spins available: {t.state?.spinCredits ?? 0} · treasury USDC: ${t.state?.balanceUsd.toFixed(2) ?? '0.00'}</p>
    </div>
  );
}

export const collectorCryptDirect: MechanicModule = { meta, Demo };
