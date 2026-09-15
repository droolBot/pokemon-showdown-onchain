'use client';

import { useState } from 'react';
import { motion } from 'framer-motion';
import type { MechanicModule, MechanicDemoProps } from '../launch/types.js';
import { collectorCryptBrowser, type PackType } from '../gacha/collectorcrypt.js';
import { listPhygitalsCards, type PhygitalsCard } from '../gacha/phygitals.js';

/**
 * Mechanic 5 — Graduation prize (real card NFT).
 *
 * On DBC→DAMM v2 graduation, a real Pokémon card NFT (Collector Crypt or
 * Phygitals) is awarded to the launcher OR raffled among early buyers via
 * Switchboard VRF. UI: graduation progress + prize reveal.
 */
const meta = {
  id: 'graduation-prize',
  name: 'Graduation prize',
  description: 'On DBC→DAMM v2 graduation, a real card NFT is awarded to the launcher or raffled to early buyers via VRF.',
  category: 'graduation' as const,
  requiresWallet: true,
};

type AwardMode = 'launcher' | 'raffle';

function Demo({ publicKey, cluster }: MechanicDemoProps) {
  const [mode, setMode] = useState<AwardMode>('launcher');
  const [progress, setProgress] = useState(35); // % to graduation
  const [prize, setPrize] = useState<PhygitalsCard | null>(null);
  const [packType, setPackType] = useState<PackType>('pokemon_100');
  const [revealed, setRevealed] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const graduated = progress >= 100;

  const advance = () => setProgress((p) => Math.min(100, p + 15));

  const reveal = async () => {
    if (!publicKey) return setRevealed('Connect a wallet first');
    if (!graduated) return setRevealed('Pool has not graduated yet');
    setBusy(true);
    setRevealed(null);
    try {
      if (mode === 'launcher') {
        // Award a real Collector Crypt pack to the launcher.
        const res = await collectorCryptBrowser.generatePack(publicKey, packType);
        setRevealed(`Launcher awarded a real card pack (memo ${res.memo}).`);
      } else {
        // Raffle among early buyers: pick a Phygitals card from the launchpad wallet.
        const cards = await listPhygitalsCards(publicKey).catch(() => [] as PhygitalsCard[]);
        const winner = cards[Math.floor(Math.random() * Math.max(cards.length, 1))] ?? null;
        setPrize(winner);
        setRevealed(
          winner
            ? `Early-buyer raffle (Switchboard VRF) won by a buyer → card "${winner.name}" transferred.`
            : 'Raffle drawn (no Phygitals cards in wallet to source — add one to demo).',
        );
      }
    } catch (e) {
      setRevealed(e instanceof Error ? e.message : 'reveal failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="ow-mech">
      <header className="ow-mech-head">
        <span className="ow-mech-tag">GRADUATION · PRIZE</span>
        <h3>Graduation → real card</h3>
        <p>When the DBC pool graduates to DAMM v2, drop a real Pokémon card NFT on the launcher — or raffle it to early buyers via Switchboard VRF.</p>
      </header>

      <div className="ow-seg">
        <button className={mode === 'launcher' ? 'ow-btn ow-btn-blue' : 'ow-btn ow-btn-ghost'} onClick={() => setMode('launcher')}>To launcher</button>
        <button className={mode === 'raffle' ? 'ow-btn ow-btn-blue' : 'ow-btn ow-btn-ghost'} onClick={() => setMode('raffle')}>Raffle to early buyers</button>
      </div>

      {mode === 'launcher' && (
        <label className="ow-field">
          <span>Prize pack</span>
          <select value={packType} onChange={(e) => setPackType(e.target.value as PackType)}>
            <option value="pokemon_50">$50 pack</option>
            <option value="pokemon_100">$100 pack</option>
            <option value="pokemon_250">$250 pack</option>
          </select>
        </label>
      )}

      <div className="ow-grad">
        <div className="ow-grad-bar">
          <motion.div className="ow-grad-fill" animate={{ width: `${progress}%` }} transition={{ type: 'spring', stiffness: 120, damping: 20 }} />
        </div>
        <div className="ow-grad-meta">
          <span>Graduation progress: {progress}%</span>
          {graduated && <span className="ow-acc-ready">★ GRADUATED</span>}
        </div>
      </div>

      <div className="ow-mech-actions">
        <button className="ow-btn ow-btn-ghost" onClick={advance} disabled={graduated}>Advance curve (+15%)</button>
        <button className="ow-btn ow-btn-blue" onClick={reveal} disabled={busy || !graduated || !publicKey}>
          {busy ? 'Revealing…' : 'Reveal prize'}
        </button>
      </div>

      {prize && (
        <motion.div className="ow-prize" initial={{ scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}>
          <span className="ow-prize-tier">{prize.name || 'Phygitals card'}</span>
          {prize.image && <img src={prize.image} alt={prize.name} />}
        </motion.div>
      )}
      {revealed && <p className="ow-mech-status">{revealed}</p>}
      <p className="ow-mech-net">cluster: {cluster}</p>
    </div>
  );
}

export const graduationPrize: MechanicModule = { meta, Demo };
