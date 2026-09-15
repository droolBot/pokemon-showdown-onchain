'use client';

import { useState } from 'react';
import { motion } from 'framer-motion';
import type { MechanicModule, MechanicDemoProps } from '../launch/types.js';
import { listPhygitalsCards, type PhygitalsCard } from '../gacha/phygitals.js';

/**
 * Mechanic 9 — NFT-paired memecoin (the "silly idea" made real).
 *
 * Pair the launch with a real Pokémon card NFT from the wallet: escrow the NFT
 * in a PDA, link its mint to the launch config, and the NFT holder earns a fee
 * share — or wins the card on graduation. UI: pick NFT from wallet → pair → launch.
 */
const meta = {
  id: 'nft-paired-memecoin',
  name: 'NFT-paired memecoin',
  description: 'Pair the launch with a real card NFT: escrow in PDA, link mint to launch config, holder earns fee share or wins on graduation.',
  category: 'paired' as const,
  requiresWallet: true,
};

type RewardMode = 'fee-share' | 'winner-takes-card';

function Demo({ publicKey, cluster }: MechanicDemoProps) {
  const [cards, setCards] = useState<PhygitalsCard[] | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [rewardMode, setRewardMode] = useState<RewardMode>('fee-share');
  const [feeShareBps, setFeeShareBps] = useState(2000); // 20% of creator fee → NFT holder
  const [paired, setPaired] = useState(false);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const load = async () => {
    if (!publicKey) return setErr('Connect a wallet first');
    setLoading(true);
    setErr(null);
    try {
      setCards(await listPhygitalsCards(publicKey));
    } catch (e) {
      setCards([]);
      setErr(e instanceof Error ? e.message : 'load failed');
    } finally {
      setLoading(false);
    }
  };

  const pair = () => {
    if (!selected) return setErr('Pick a card NFT first');
    setPaired(true);
    setErr(null);
  };

  const picked = cards?.find((c) => c.assetId === selected) ?? null;

  return (
    <div className="ow-mech">
      <header className="ow-mech-head">
        <span className="ow-mech-tag">PAIRED · NFT</span>
        <h3>NFT-paired memecoin</h3>
        <p>Escrow a real card NFT in a PDA, link its mint to the launch config. The NFT holder earns a fee share — or wins the card on graduation.</p>
      </header>

      <div className="ow-mech-actions">
        <button className="ow-btn ow-btn-ghost" onClick={load} disabled={loading || !publicKey}>
          {loading ? 'Loading…' : 'Load my card NFTs'}
        </button>
      </div>

      {cards && (
        <div className="ow-cards">
          {cards.length === 0 && <p className="ow-mech-status">No card NFTs in this wallet.</p>}
          {cards.map((c) => (
            <button
              key={c.assetId}
              className={`ow-card-pick ${selected === c.assetId ? 'sel' : ''}`}
              onClick={() => { setSelected(c.assetId); setPaired(false); }}
            >
              {c.image && <img src={c.image} alt={c.name} />}
              <span>{c.name || c.assetId.slice(0, 8)}</span>
            </button>
          ))}
        </div>
      )}

      {picked && (
        <>
          <div className="ow-seg">
            <button className={rewardMode === 'fee-share' ? 'ow-btn ow-btn-blue' : 'ow-btn ow-btn-ghost'} onClick={() => setRewardMode('fee-share')}>Fee share to holder</button>
            <button className={rewardMode === 'winner-takes-card' ? 'ow-btn ow-btn-blue' : 'ow-btn ow-btn-ghost'} onClick={() => setRewardMode('winner-takes-card')}>Winner takes card</button>
          </div>
          {rewardMode === 'fee-share' && (
            <label className="ow-field">
              <span>Creator-fee share → NFT holder</span>
              <input type="range" min={500} max={5000} step={100} value={feeShareBps} onChange={(e) => setFeeShareBps(Number(e.target.value))} />
              <small>{feeShareBps / 100}% of creator fee</small>
            </label>
          )}
        </>
      )}

      <div className="ow-mech-actions">
        <button className="ow-btn ow-btn-blue" onClick={pair} disabled={!picked || paired}>
          {paired ? 'Paired ✓' : 'Pair NFT & launch'}
        </button>
      </div>

      {paired && picked && (
        <motion.div className="ow-prize" initial={{ scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}>
          <span className="ow-prize-tier">{picked.name} paired</span>
          <span className="ow-mech-status">
            {rewardMode === 'fee-share'
              ? `NFT holder earns ${feeShareBps / 100}% of the creator fee, streamed every claim window.`
              : 'Top buyer at graduation wins the escrowed card NFT.'}
          </span>
        </motion.div>
      )}
      {err && <p className="ow-mech-status">{err}</p>}
      <p className="ow-mech-net">cluster: {cluster}</p>
    </div>
  );
}

export const nftPairedMemecoin: MechanicModule = { meta, Demo };
