'use client';

import { useState } from 'react';
import { motion } from 'framer-motion';
import { PublicKey } from '@solana/web3.js';
import type { MechanicModule, MechanicDemoProps } from '../launch/types.js';
import {
  type GachaPoolConfig,
  type GachaPrizeTier,
  validateGachaPool,
  drawGachaPrize,
  GACHA_POOL_LAUNCH_COST_LAMPORTS,
} from '../gacha/opengacha-model.js';
import { listPhygitalsCards, type PhygitalsCard } from '../gacha/phygitals.js';

/**
 * Mechanic 4 — OpenGacha-style pool stocked with REAL card NFTs.
 *
 * Model/fork OpenGacha escrow + settlement: deposit real Pokémon card NFTs
 * (Collector Crypt redeemable NFTs or Phygitals cNFTs) as prizes, VRF draws
 * distribute real card NFTs to buyers/holders, on-chain fee split, "keep the
 * card or take the buyback". Pool launch ~0.2 SOL.
 */
const meta = {
  id: 'opengacha-card-pool',
  name: 'OpenGacha card pool',
  description: 'Pool stocked with real Collector Crypt / Phygitals card NFTs; VRF draws; keep or take the buyback.',
  category: 'gacha' as const,
  requiresWallet: true,
};

const DEFAULT_TIERS: GachaPrizeTier[] = [
  { label: 'Common', weight: 60, prizeAssetId: 'collector-crypt-common-001', standard: 'collector-crypt', buybackUsdc: 25 },
  { label: 'Rare', weight: 28, prizeAssetId: 'collector-crypt-rare-001', standard: 'collector-crypt', buybackUsdc: 75 },
  { label: 'Holo', weight: 10, prizeAssetId: 'phygitals-holo-001', standard: 'phygitals', buybackUsdc: 200 },
  { label: 'Charizard', weight: 2, prizeAssetId: 'phygitals-charizard-001', standard: 'phygitals', buybackUsdc: 1500 },
];

function Demo({ publicKey, cluster }: MechanicDemoProps) {
  const [pullPrice, setPullPrice] = useState(0.2); // SOL
  const [tiers] = useState<GachaPrizeTier[]>(DEFAULT_TIERS);
  const [cards, setCards] = useState<PhygitalsCard[] | null>(null);
  const [drawn, setDrawn] = useState<GachaPrizeTier | null>(null);
  const [spinning, setSpinning] = useState(false);
  const [keep, setKeep] = useState<boolean | null>(null);

  const config: GachaPoolConfig = {
    authority: publicKey ? new PublicKey(publicKey) : new PublicKey('11111111111111111111111111111111'),
    pullPrice: Math.round(pullPrice * 1e9),
    tiers,
    feeSplit: { launcherBps: 4000, treasuryBps: 2000, buybackReserveBps: 4000 },
    minPulls: 10,
  };
  const validation = validateGachaPool(config);

  const loadCards = async () => {
    if (!publicKey) return;
    try {
      setCards(await listPhygitalsCards(publicKey));
    } catch {
      setCards([]);
    }
  };

  const draw = () => {
    setSpinning(true);
    setKeep(null);
    setDrawn(null);
    setTimeout(() => {
      // Demo randomness; production uses Switchboard commit/reveal.
      const random = new Uint8Array(32);
      crypto.getRandomValues(random);
      const res = drawGachaPrize(config, random);
      setDrawn(res.tier);
      setSpinning(false);
    }, 900);
  };

  return (
    <div className="ow-mech">
      <header className="ow-mech-head">
        <span className="ow-mech-tag">GACHA · POOL</span>
        <h3>OpenGacha pool — real card prizes</h3>
        <p>Escrow real card NFTs as prizes. VRF draws distribute them; winner keeps the card or takes the USDC buyback. Launch ≈ {GACHA_POOL_LAUNCH_COST_LAMPORTS / 1e9} SOL.</p>
      </header>

      <label className="ow-field">
        <span>Pull price (SOL)</span>
        <input type="number" value={pullPrice} min={0.05} step={0.05} onChange={(e) => setPullPrice(Number(e.target.value))} />
      </label>

      <div className="ow-tiers">
        {tiers.map((t) => (
          <div key={t.label} className="ow-tier">
            <span className="ow-tier-name">{t.label}</span>
            <span className="ow-tier-w">{t.weight}%</span>
            <span className="ow-tier-std">{t.standard}</span>
            {t.buybackUsdc && <span className="ow-tier-bb">buyback ${t.buybackUsdc}</span>}
          </div>
        ))}
      </div>

      <div className="ow-mech-actions">
        <button className="ow-btn ow-btn-ghost" onClick={loadCards} disabled={!publicKey}>Load my Phygitals cards</button>
        <button className="ow-btn ow-btn-blue" onClick={draw} disabled={spinning || !publicKey || !!validation}>
          {spinning ? 'Drawing…' : 'Pull (VRF)'}
        </button>
      </div>

      {cards && (
        <div className="ow-cards">
          <span>Phygitals cards in wallet: {cards.length}</span>
          {cards.slice(0, 4).map((c) => (
            <div key={c.assetId} className="ow-card-mini">{c.name || c.assetId.slice(0, 8)}</div>
          ))}
        </div>
      )}

      {drawn && (
        <motion.div className="ow-prize" initial={{ scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}>
          <span className="ow-prize-tier">{drawn.label} · {drawn.standard}</span>
          {keep === null ? (
            <div className="ow-mech-actions">
              <button className="ow-btn ow-btn-blue" onClick={() => setKeep(true)}>Keep the card</button>
              <button className="ow-btn ow-btn-ghost" onClick={() => setKeep(false)}>
                Take buyback{drawn.buybackUsdc ? ` ($${drawn.buybackUsdc})` : ''}
              </button>
            </div>
          ) : (
            <span className="ow-mech-status">{keep ? 'Card kept — NFT stays with you.' : 'Sold back for USDC.'}</span>
          )}
        </motion.div>
      )}
      {validation && <p className="ow-mech-status">config invalid: {validation}</p>}
      <p className="ow-mech-net">cluster: {cluster}</p>
    </div>
  );
}

export const opengachaCardPool: MechanicModule = { meta, Demo };
