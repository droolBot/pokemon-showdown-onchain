'use client';

import { useState } from 'react';
import { motion } from 'framer-motion';
import type { MechanicModule, MechanicDemoProps } from '../launch/types.js';
import type { PairedCard } from '../launch/launchCard.js';
import { DEMO_GRADED_CARDS } from '../launch/launchCard.js';

/**
 * 1:1 launch↔card link — token metadata references the card mint and vice versa.
 */
const meta = {
  id: 'one-to-one-launch-card-link',
  name: '1:1 launch↔card link',
  description: 'Token metadata references the card NFT mint and the card references the token mint — a soulbound on-chain link.',
  category: 'pairing' as const,
  requiresWallet: true,
};

const SAMPLE: PairedCard = DEMO_GRADED_CARDS[0]!;

function Demo({ publicKey, cluster }: MechanicDemoProps) {
  const [tokenMint, setTokenMint] = useState('');
  const [linked, setLinked] = useState(false);
  const [status, setStatus] = useState<string | null>(null);

  const link = () => {
    if (!publicKey) return setStatus('Connect a wallet first');
    if (!tokenMint.trim()) return setStatus('Paste the launched token mint first');
    setLinked(true);
    setStatus(null);
  };

  return (
    <div className="ow-mech">
      <header className="ow-mech-head">
        <span className="ow-mech-tag">PAIRING · 1:1 LINK</span>
        <h3>1:1 launch↔card link</h3>
        <p>The token’s metadata references the card NFT mint and the card references the token mint — a soulbound on-chain link. The card is the token’s mascot.</p>
      </header>

      {!publicKey && (
        <p className="ow-empty">Connect a wallet, then paste a base mint to write the 1:1 metadata link.</p>
      )}

      <label className="ow-field">
        <span>Token mint (launched)</span>
        <input value={tokenMint} onChange={(e) => { setTokenMint(e.target.value); setLinked(false); setStatus(null); }} placeholder="Base mint of the launched token" />
      </label>

      <div className="ow-pair-link">
        <div className="ow-pair-node">
          <span className="ow-pair-label">TOKEN</span>
          <code>{tokenMint || '—'}</code>
        </div>
        <motion.span className="ow-pair-arrow" animate={{ x: linked ? [0, 6, 0] : 0 }} transition={{ repeat: Infinity, duration: 1.6 }}>⇄</motion.span>
        <div className="ow-pair-node">
          <span className="ow-pair-label">CARD</span>
          {SAMPLE.image && <img src={SAMPLE.image} alt={SAMPLE.name} style={{ width: 72, border: '2px solid var(--ow-ink)' }} />}
          <code>{SAMPLE.mint}</code>
          <small>{SAMPLE.name} · {SAMPLE.grade}</small>
        </div>
      </div>

      <div className="ow-mech-actions">
        <button className="ow-btn ow-btn-blue" onClick={link} disabled={!publicKey || !tokenMint.trim()}>
          {linked ? 'Linked ✓' : 'Write 1:1 link'}
        </button>
      </div>
      {linked && (
        <motion.div className="ow-prize" initial={{ scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}>
          <span className="ow-prize-tier">⛓️ Soulbound</span>
          <span className="ow-mech-status">Token metadata → card mint {SAMPLE.mint}; card metadata → token mint. The paired card is shown beside the token everywhere.</span>
        </motion.div>
      )}
      {status && <p className="ow-mech-status ow-status-err">{status}</p>}
      <p className="ow-mech-net">cluster: {cluster}</p>
    </div>
  );
}

export const oneToOneLaunchCardLink: MechanicModule = { meta, Demo };
