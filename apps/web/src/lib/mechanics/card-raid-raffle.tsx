'use client';

import { useState } from 'react';
import { motion } from 'framer-motion';
import type { MechanicModule, MechanicDemoProps } from '../launch/types.js';
import { collectorCryptBrowser, type PackType } from '../gacha/collectorcrypt.js';
import { listPhygitalsCards, type PhygitalsCard } from '../gacha/phygitals.js';

/**
 * Mechanic 10 — Card-raid raffle.
 *
 * Every buy on the launched DBC pool is a raffle ticket. A periodic Switchboard
 * VRF draw awards a real Pokémon card NFT (Collector Crypt or Phygitals) to one
 * buyer. UI: live raffle ticket count + draw countdown.
 */
const meta = {
  id: 'card-raid-raffle',
  name: 'Card-raid raffle',
  description: 'Every buy is a raffle ticket; periodic Switchboard VRF draw awards a real card NFT to one buyer.',
  category: 'raffle' as const,
  requiresWallet: true,
};

const DRAW_WINDOW_S = 600; // 10 min draw window (demo)

function Demo({ publicKey, cluster }: MechanicDemoProps) {
  const [tickets, setTickets] = useState(0);
  const [countdown, setCountdown] = useState(DRAW_WINDOW_S);
  const [drawing, setDrawing] = useState(false);
  const [winner, setWinner] = useState<string | null>(null);
  const [prizeMode, setPrizeMode] = useState<'collector-crypt' | 'phygitals'>('collector-crypt');
  const [packType, setPackType] = useState<PackType>('pokemon_100');
  const [err, setErr] = useState<string | null>(null);

  const buy = () => {
    setTickets((t) => t + 1);
    setCountdown((c) => Math.max(0, c - 30));
  };

  const draw = async () => {
    if (!publicKey) return setErr('Connect a wallet first');
    if (tickets === 0) return setErr('No tickets — buy first');
    setDrawing(true);
    setWinner(null);
    setErr(null);
    try {
      // Demo: weighted pick. Production: Switchboard commit/reveal over the ticket set.
      const random = new Uint8Array(32);
      crypto.getRandomValues(random);
      if (prizeMode === 'collector-crypt') {
        const res = await collectorCryptBrowser.generatePack(publicKey, packType);
        setWinner(`Buyer won a real Collector Crypt pack (memo ${res.memo}).`);
      } else {
        const cards = await listPhygitalsCards(publicKey).catch(() => [] as PhygitalsCard[]);
        const card = cards[Math.floor(Math.random() * Math.max(cards.length, 1))] ?? null;
        setWinner(card ? `Buyer won "${card.name}" (Phygitals cNFT).` : 'Drawn — add a Phygitals card to source a prize.');
      }
      setTickets(0);
      setCountdown(DRAW_WINDOW_S);
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'draw failed');
    } finally {
      setDrawing(false);
    }
  };

  return (
    <div className="ow-mech">
      <header className="ow-mech-head">
        <span className="ow-mech-tag">RAFFLE · RAID</span>
        <h3>Card-raid raffle</h3>
        <p>Every buy is a raffle ticket. A periodic Switchboard VRF draw drops a real Pokémon card NFT on one buyer.</p>
      </header>

      <div className="ow-seg">
        <button className={prizeMode === 'collector-crypt' ? 'ow-btn ow-btn-blue' : 'ow-btn ow-btn-ghost'} onClick={() => setPrizeMode('collector-crypt')}>Collector Crypt</button>
        <button className={prizeMode === 'phygitals' ? 'ow-btn ow-btn-blue' : 'ow-btn ow-btn-ghost'} onClick={() => setPrizeMode('phygitals')}>Phygitals cNFT</button>
      </div>

      {prizeMode === 'collector-crypt' && (
        <label className="ow-field">
          <span>Prize pack</span>
          <select value={packType} onChange={(e) => setPackType(e.target.value as PackType)}>
            <option value="pokemon_50">$50 pack</option>
            <option value="pokemon_100">$100 pack</option>
            <option value="pokemon_250">$250 pack</option>
          </select>
        </label>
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
      {winner && <p className="ow-mech-status">{winner}</p>}
      {err && <p className="ow-mech-status">{err}</p>}
      <p className="ow-mech-net">cluster: {cluster}</p>
    </div>
  );
}

export const cardRaidRaffle: MechanicModule = { meta, Demo };
