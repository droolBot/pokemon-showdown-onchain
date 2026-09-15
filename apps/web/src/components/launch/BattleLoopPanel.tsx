'use client';

import { useState } from 'react';
import { motion } from 'framer-motion';
import Link from 'next/link';
import { Icon } from '@/components/Icon';
import {
  buildMascotFighter,
  resolveRaid,
  battleWinToSpins,
  DEFAULT_EVOLUTIONS,
  type Raid,
} from '@/lib/launch/battle-loop';

/**
 * BattleLoopPanel — a SMALL downstream section on /launch.
 *
 * The core innovation is the launch↔card pairing (the mechanics above). This
 * panel explains the downstream arena loop: the real cards won from a launch
 * become usable fighters in the existing Pokémon Showdown arena (via setTeam),
 * driving more activity → more fees → more cards. It also surfaces a live
 * raid/gym state between launched tokens. It is intentionally compact.
 */
const SAMPLE_RAID: Raid = {
  id: 'raid-001',
  attackerLaunchId: 'FOX (Fire)',
  defenderLaunchId: 'TURT (Water)',
  attackerVolumeUsd: 4200,
  defenderVolumeUsd: 3100,
  endsAt: Date.now() + 600_000,
};

export function BattleLoopPanel() {
  const [raid] = useState<Raid>(SAMPLE_RAID);
  const [resolved, setResolved] = useState<{ winnerLaunchId: string; loserLaunchId: string } | null>(null);
  const [streak, setStreak] = useState(0);
  const [spins, setSpins] = useState(0);

  const mascot = buildMascotFighter({
    launchId: 'FOX',
    species: 'Charizard',
    symbol: 'FOX',
    mcapUsd: 12_000,
    stages: DEFAULT_EVOLUTIONS,
  });

  const resolve = () => {
    const r = resolveRaid(raid);
    setResolved(r);
    // The losing token's treasury funds a gacha spin for the winning community.
    setSpins((s) => s + 1);
  };

  const winBattle = () => {
    setStreak((s) => s + 1);
    setSpins((s) => s + battleWinToSpins(streak + 1));
  };

  return (
    <section id="arena-loop" className="ow-sec ow-arena-loop">
      <div className="ow-sec-head">
        <span className="ow-sec-kicker">■ ARENA LOOP (downstream)</span>
        <h2 className="ow-h2">And these cards can fight</h2>
        <span className="ow-rule" />
      </div>

      <p className="ow-arena-lede">
        Every real card won from a launch becomes a usable fighter in the existing Pokémon Showdown arena
        (the card NFT joins your team). Win battles → earn more gacha spins → win more cards. More
        activity → more fees → more real cards. The launch↔card pairing is the core; the arena is the flywheel.
      </p>

      <div className="ow-arena-grid">
        <div className="ow-arena-card">
          <span className="ow-mech-tag">MASCOT FIGHTER</span>
          <h3>{mascot.species}</h3>
          <div className="ow-cp-meter">
            <motion.div className="ow-cp-fill" animate={{ width: `${Math.min(100, (mascot.cp / 1200) * 100)}%` }} />
          </div>
          <div className="ow-arena-meta">
            <span>CP {mascot.cp}</span>
            <span>evolution: {mascot.evolution.name}</span>
            <span className="ow-type-chip" style={{ background: 'var(--ow-red)' }}>{mascot.type}</span>
          </div>
          <Link className="ow-btn ow-btn-ghost" href="/battle"><Icon name="sword" size={14} /> Take it to /battle</Link>
        </div>

        <div className="ow-arena-card">
          <span className="ow-mech-tag">LIVE RAID (gym)</span>
          <h3>{raid.attackerLaunchId} vs {raid.defenderLaunchId}</h3>
          <div className="ow-raid">
            <div className="ow-raid-tickets">
              <motion.span initial={{ scale: 1.4 }} animate={{ scale: 1 }}>${raid.attackerVolumeUsd.toLocaleString()}</motion.span>
              <small>attacker volume</small>
            </div>
            <div className="ow-raid-tickets">
              <motion.span initial={{ scale: 1.4 }} animate={{ scale: 1 }}>${raid.defenderVolumeUsd.toLocaleString()}</motion.span>
              <small>defender volume</small>
            </div>
          </div>
          <div className="ow-mech-actions">
            <button className="ow-btn ow-btn-blue" onClick={resolve} disabled={!!resolved}>Resolve raid</button>
          </div>
          {resolved && (
            <p className="ow-mech-status">
              {resolved.winnerLaunchId} won the gym battle; {resolved.loserLaunchId}’s treasury funds a gacha spin for the winning community.
            </p>
          )}
        </div>

        <div className="ow-arena-card">
          <span className="ow-mech-tag">BATTLE → SPINS</span>
          <h3>Win battles → earn spins</h3>
          <div className="ow-raid">
            <div className="ow-raid-tickets">
              <motion.span key={streak} initial={{ scale: 1.4 }} animate={{ scale: 1 }}>{streak}</motion.span>
              <small>win streak</small>
            </div>
            <div className="ow-raid-tickets">
              <motion.span key={spins} initial={{ scale: 1.4 }} animate={{ scale: 1 }}>{spins}</motion.span>
              <small>spins earned</small>
            </div>
          </div>
          <div className="ow-mech-actions">
            <button className="ow-btn ow-btn-ghost" onClick={winBattle}>+ Win an arena battle</button>
          </div>
          <p className="ow-mech-status">Each win = {battleWinToSpins(streak + 1)} gacha spin(s) → real cards.</p>
        </div>
      </div>
    </section>
  );
}
