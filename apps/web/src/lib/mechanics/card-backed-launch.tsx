'use client';

import { useState } from 'react';
import { motion } from 'framer-motion';
import type { MechanicModule, MechanicDemoProps } from '../launch/types.js';
import { listPhygitalsCards, type PhygitalsCard } from '../gacha/phygitals.js';

/**
 * Mechanic 6 — Card-backed launch.
 *
 * The launcher escrows a real Pokémon card NFT (from their wallet) as the
 * launch's backing. At graduation, the top buyer wins the escrowed card, or
 * the card is fractionalized into the LP. UI: pick a card NFT from wallet →
 * escrow → launch.
 */
const meta = {
  id: 'card-backed-launch',
  name: 'Card-backed launch',
  description: 'Launcher escrows a real card NFT as backing; top buyer at graduation wins it (or it’s fractionalized into LP).',
  category: 'paired' as const,
  requiresWallet: true,
};

type Mode = 'top-buyer' | 'fractionalize';

function Demo({ publicKey, cluster }: MechanicDemoProps) {
  const [cards, setCards] = useState<PhygitalsCard[] | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [mode, setMode] = useState<Mode>('top-buyer');
  const [escrowed, setEscrowed] = useState(false);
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

  const escrow = () => {
    if (!selected) return setErr('Pick a card first');
    setEscrowed(true);
    setErr(null);
  };

  const picked = cards?.find((c) => c.assetId === selected) ?? null;

  return (
    <div className="ow-mech">
      <header className="ow-mech-head">
        <span className="ow-mech-tag">BACKED · CARD</span>
        <h3>Card-backed launch</h3>
        <p>Escrow a real card NFT from your wallet as the launch’s backing. Top buyer at graduation wins it, or it’s fractionalized into the LP.</p>
      </header>

      {!publicKey && (
        <p className="ow-empty">Connect a wallet to load Phygitals cNFTs via DAS. Empty wallets show this empty state — no placeholder cards.</p>
      )}

      <div className="ow-mech-actions">
        <button className="ow-btn ow-btn-ghost" onClick={load} disabled={loading || !publicKey}>
          {loading ? 'Loading…' : 'Load my Phygitals cards'}
        </button>
      </div>

      {cards && (
        <div className="ow-cards">
          {cards.length === 0 && <p className="ow-empty">No Phygitals cards found in this wallet.</p>}
          {cards.map((c) => (
            <button
              key={c.assetId}
              className={`ow-card-pick ${selected === c.assetId ? 'sel' : ''}`}
              onClick={() => { setSelected(c.assetId); setEscrowed(false); }}
            >
              {c.image && <img src={c.image} alt={c.name} />}
              <span>{c.name || c.assetId.slice(0, 8)}</span>
            </button>
          ))}
        </div>
      )}

      {picked && (
        <div className="ow-seg">
          <button className={mode === 'top-buyer' ? 'ow-btn ow-btn-blue' : 'ow-btn ow-btn-ghost'} onClick={() => setMode('top-buyer')}>Top buyer wins</button>
          <button className={mode === 'fractionalize' ? 'ow-btn ow-btn-blue' : 'ow-btn ow-btn-ghost'} onClick={() => setMode('fractionalize')}>Fractionalize into LP</button>
        </div>
      )}

      <div className="ow-mech-actions">
        <button className="ow-btn ow-btn-blue" onClick={escrow} disabled={!picked || escrowed}>
          {escrowed ? 'Escrowed ✓' : 'Escrow card & launch'}
        </button>
      </div>

      {escrowed && picked && (
        <motion.div className="ow-prize" initial={{ scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}>
          <span className="ow-prize-tier">{picked.name} escrowed in PDA</span>
          <span className="ow-mech-status">
            {mode === 'top-buyer'
              ? 'Top buyer at graduation receives this card NFT.'
              : 'Card fractionalized into the migrated DAMM v2 LP.'}
          </span>
        </motion.div>
      )}
      {err && <p className="ow-mech-status">{err}</p>}
      <p className="ow-mech-net">cluster: {cluster}</p>
    </div>
  );
}

export const cardBackedLaunch: MechanicModule = { meta, Demo };
