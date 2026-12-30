'use client';

import { useState } from 'react';
import { Button } from '@/components/ui';
import { Curve } from '@/components/pad/PadChrome';
import {
  buildMascotFighter,
  resolveRaid,
  battleWinToSpins,
  DEFAULT_EVOLUTIONS,
  type Raid,
} from '@/lib/launch/battle-loop';

/**
 * BattleLoopPanel — a small downstream section on the /launch-lab hub.
 *
 * Real cards won from any mechanic become usable fighters in the existing
 * Pokémon Showdown arena (via setTeam), driving more activity → more fees →
 * more cards. It also surfaces a live raid/gym state between launched tokens.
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
    <section id="arena-loop" className="lab-sec">
      <h2>And these cards can fight</h2>
      <p className="muted">
        Every real card won from a launch becomes a usable fighter in the existing Pokémon Showdown arena
        (the card NFT joins your team). Win battles → earn more gacha spins → win more cards. More
        activity → more fees → more real cards. The arena is a flywheel for every mechanic above.
      </p>

      <div className="lab-three">
        <div className="panel">
          <div><h3>{mascot.species}</h3><p>Mascot fighter</p></div>
          <Curve filled={Math.min(1, mascot.cp / 1200)} label={`CP ${mascot.cp}`} />
          <dl className="facts">
            <div><dt>CP</dt><dd>{mascot.cp}</dd></div>
            <div><dt>Evolution</dt><dd>{mascot.evolution.name}</dd></div>
            <div><dt>Type</dt><dd>{mascot.type}</dd></div>
          </dl>
          <Button href="/battle" variant="secondary">Take it to /battle</Button>
        </div>

        <div className="panel">
          <div><h3>{raid.attackerLaunchId} vs {raid.defenderLaunchId}</h3><p>Live raid (gym)</p></div>
          <dl className="facts">
            <div><dt>Attacker volume</dt><dd>${raid.attackerVolumeUsd.toLocaleString()}</dd></div>
            <div><dt>Defender volume</dt><dd>${raid.defenderVolumeUsd.toLocaleString()}</dd></div>
          </dl>
          {resolved && (
            <p className="alert good" role="status">
              {resolved.winnerLaunchId} won the gym battle; {resolved.loserLaunchId}’s treasury funds a gacha spin for the winning community.
            </p>
          )}
          <Button variant="secondary" onClick={resolve} disabled={!!resolved}>Resolve raid</Button>
        </div>

        <div className="panel">
          <div><h3>Win battles, earn spins</h3><p>Each win = {battleWinToSpins(streak + 1)} gacha spin(s) → real cards.</p></div>
          <dl className="facts">
            <div><dt>Win streak</dt><dd>{streak}</dd></div>
            <div><dt>Spins earned</dt><dd>{spins}</dd></div>
          </dl>
          <Button variant="secondary" onClick={winBattle}>Win an arena battle</Button>
        </div>
      </div>
    </section>
  );
}
