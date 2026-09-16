'use client';

import { useState } from 'react';
import { motion } from 'framer-motion';
import type { MechanicModule, MechanicDemoProps } from '../launch/types.js';
import { useTreasury } from '../launch/useTreasury.js';
import type { SpinResult } from '../launch/treasury.js';

/**
 * Mechanic 10 — Card-raid raffle (real card from the treasury).
 *
 * Every buy on the launched DBC pool is a raffle ticket. A periodic Switchboard
 * VRF draw awards a real Pokémon card NFT — bought by the launch's trading
 * fees and held in the treasury escrow — to one buyer. Value flows tokens →
 * cards. UI: live raffle ticket count + draw countdown.
 */
const meta = {
  id: 'card-raid-raffle',
  name: 'Card-raid raffle',
  description: 'Every buy is a raffle ticket; periodic Switchboard VRF draw awards a real card the treasury bought with fees.',
  category: 'raffle' as const,
  requiresWallet: true,
};

const DRAW_WINDOW_S = 600; // 10 min draw window (demo)

function Demo({ publicKey, cluster }: MechanicDemoProps) {
  const t = useTreasury(cluster);
  const [tickets, setTickets] = useState(0);
  const [countdown, setCountdown] = useState(DRAW_WINDOW_S);
  const [drawing, setDrawing] = useState(false);
  const [winner, setWinner] = useState<string | null>(null);
  const [won, setWon] = useState<SpinResult | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const buy = () => {
    setTickets((n) => n + 1);
    setCountdown((c) => Math.max(0, c - 30));
  };

  const draw = async () => {
    if (!publicKey) return setErr('Connect a wallet first');
    if (tickets === 0) return setErr('No tickets — buy first');
    setDrawing(true);
    setWinner(null);
    setWon(null);
    setErr(null);
    try {
      // Demo: weighted pick. Production: Switchboard commit/reveal over the ticket set.
      const random = new Uint8Array(32);
      crypto.getRandomValues(random);
      // Credit a gacha spin to the winner (VRF delivers a random real card bought by the launch's fees).
      const spin = await t.creditSpin(publicKey!);
      setWon(spin);
      setWinner(`A buyer won "${spin.cardName}" (${spin.tier}) — a real card via gacha spin.`);
      setTickets(0);
      setCountdown(DRAW_WINDOW_S);
    } catch (e) {
      setErr(e instanceof Error ? `${e.message} — fund the treasury first.` : 'draw failed');
    } finally {
      setDrawing(false);
    }
  };

  return (
    <div className="ow-mech">
      <header className="ow-mech-head">
        <span className="ow-mech-tag">RAFFLE · RAID</span>
        <h3>Card-raid raffle</h3>
        <p>Every buy is a raffle ticket. A periodic Switchboard VRF draw drops a real Pokémon card — bought by the launch's fees — on one buyer.</p>
      </header>

      {!publicKey && (
        <p className="ow-empty">Connect a wallet, buy tickets, then draw. Production draws use Switchboard VRF over the ticket set.</p>
      )}

      <div className="ow-raid">
        <div className="ow-raid-tickets">
          <motion.span key={tickets} initial={{ scale: 1.4 }} animate={{ scale: 1 }}>
            {tickets}
          </motion.span>
          <small>tickets</small>
        </div>
        <div className="ow-raid-cd">
          <span>next draw in</span>
          <b>{Math.floor(countdown / 60)}m {countdown % 60}s</b>
        </div>
      </div>

      <div className="ow-mech-actions">
        <button className="ow-btn ow-btn-ghost" onClick={buy} disabled={!publicKey}>Buy (+1 ticket)</button>
        <button className="ow-btn ow-btn-blue" onClick={draw} disabled={drawing || tickets === 0 || !publicKey}>
          {drawing ? 'Drawing (VRF)…' : 'Draw now'}
        </button>
      </div>
      {won && (
        <motion.div className="ow-prize" initial={{ scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}>
          <span className="ow-prize-tier">✓ {won.cardName}</span>
          <span className="ow-prize-mint">{won.tier} · from {won.supplier}{won.nftMint ? ` · ${won.nftMint}` : ''}</span>
        </motion.div>
      )}
      {winner && <p className="ow-mech-status">{winner}</p>}
      {err && <p className="ow-mech-status">{err}</p>}
      <p className="ow-mech-net">cluster: {cluster} · spins available: {t.state?.spinCredits ?? 0}</p>
    </div>
  );
}

export const cardRaidRaffle: MechanicModule = { meta, Demo };
