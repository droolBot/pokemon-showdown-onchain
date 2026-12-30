'use client';

import { useState } from 'react';
import { payout } from '@/lib/payout';

/** The docs' interactive pieces. Numbers mirror the code: battle-engine tables, settlement computeFee. */

const RARITY: [string, number][] = [
  ['Common', 50], ['Uncommon', 55], ['Rare', 62], ['Double Rare', 64], ['Rare Holo', 65], ['Radiant Rare', 66],
  ['Rare Holo V', 67], ['Ultra Rare', 70], ['Illustration Rare', 73], ['Secret Rare', 75], ['Hyper Rare', 77],
  ['Special Illustration Rare', 78], ['Rainbow Rare', 79], ['Gold Rare', 80],
];
const TIER: [string, number][] = [
  ['Regular', 0], ['Prime', 3], ['BREAK', 4], ['V', 5], ['LV.X', 6], ['ex / EX', 7], ['GX', 8], ['VSTAR', 9], ['VMAX', 10],
];

export function LevelCalculator() {
  const [rarity, setRarity] = useState(4);
  const [tier, setTier] = useState(0);
  const [grade, setGrade] = useState(0); // 0: not graded, which counts as a 5
  const [year, setYear] = useState(1999);
  const [owner, setOwner] = useState(false);
  const g = grade || 5;
  const parts: [string, number][] = [
    ['Rarity', RARITY[rarity]![1]],
    ['Grade', Math.floor((g / 10) * 8)],
    ['Kind', TIER[tier]![1]],
    ['Age', year < 2000 ? 6 : year < 2003 ? 3 : 0],
    ['Trainer’s card', owner ? 2 : 0],
  ];
  const level = Math.max(1, Math.min(100, parts.reduce((s, p) => s + p[1], 0)));
  const ivFloor = Math.max(0, Math.min(31, Math.floor((g / 10) * 20)));
  const shade = (k: number) => ({ '--o': [0.94, 0.72, 0.54, 0.38, 0.24][k] }) as React.CSSProperties;
  return (
    <div className="dx-widget panel">
      <p className="dx-w-level">Level <b>{level}</b> <span className="muted">Each stat rolls from {ivFloor} to 31</span></p>
      <div className="dx-w-bar" aria-hidden>{parts.map(([label, v], k) => v > 0 && <i key={label} style={{ ...shade(k), flexBasis: `${v}%` }} />)}</div>
      <p className="dx-w-parts">{parts.map(([label, v], k) => <span key={label} style={shade(k)}>{label} <b>{k ? `+${v}` : v}</b></span>)}</p>
      <div className="dx-w-grid">
        <label>Rarity
          <select className="select" value={rarity} onChange={(e) => setRarity(Number(e.target.value))}>
            {RARITY.map((r, i) => <option key={r[0]} value={i}>{r[0]} ({r[1]})</option>)}
          </select>
        </label>
        <label>Kind of card
          <select className="select" value={tier} onChange={(e) => setTier(Number(e.target.value))}>
            {TIER.map((t, i) => <option key={t[0]} value={i}>{t[0]} (+{t[1]})</option>)}
          </select>
        </label>
        <label><span>Year <b>{year}</b></span>
          <input type="range" min={1996} max={2026} value={year} onChange={(e) => setYear(Number(e.target.value))} />
        </label>
        <label><span>Grade <b>{grade || 'none'}</b></span>
          <input type="range" min={0} max={10} value={grade} onChange={(e) => setGrade(Number(e.target.value))} />
        </label>
        <label className="pref-row"><span>A trainer’s card, like Misty’s or Team Rocket’s</span><input type="checkbox" checked={owner} onChange={(e) => setOwner(e.target.checked)} /></label>
      </div>
    </div>
  );
}

const STEPS = [
  { label: 'Terms lock', detail: 'A random match pairs two trainers who staked the same SOL amount, or both players accept the same terms in a challenge.' },
  { label: 'Pre-checks', detail: "The server re-checks that every card on both teams is still in its owner's wallet. For a card wager it checks that the staked card belongs to one of the players and is battle-ready. Cards from Add a card cancel the match." },
  { label: 'Deposit', detail: "Each depositor gets one wallet request and has 2 minutes to approve it. SOL players send their stake to escrow. A card's owner signs a transfer of that card to escrow." },
  { label: 'Verify', detail: 'The server reads each deposit transaction from the chain: the right amount or the right card, from your wallet, into escrow, never used before. Only then does it count.' },
  { label: 'Battle', detail: 'When every stake is in escrow, the battle starts. Nobody can withdraw a stake during the battle.' },
  { label: 'Settle', detail: 'One escrow transaction pays the winner the pot minus 2.5%, pays the fee to the treasury, and moves a staked card to the winner. A tie refunds everything instead.' },
];

export function EscrowSteps() {
  const [active, setActive] = useState(0);
  return (
    <div className="dx-widget panel">
      <div className="dx-w-steps">
        {STEPS.map((s, i) => <button key={s.label} type="button" aria-pressed={i === active} onClick={() => setActive(i)} className={i === active ? 'on' : i < active ? 'done' : undefined}>{s.label}</button>)}
      </div>
      <p className="dx-w-detail">{STEPS[active]!.detail}</p>
      <div className="row">
        <button type="button" className="btn sm" disabled={active === 0} onClick={() => setActive(active - 1)}>Back</button>
        <button type="button" className="btn sm" disabled={active === STEPS.length - 1} onClick={() => setActive(active + 1)}>Next</button>
      </div>
    </div>
  );
}

export function PayoutCalculator() {
  const [stake, setStake] = useState(0.002);
  const { pot, fee, winner } = payout(stake);
  const sol = (n: number) => n.toLocaleString(undefined, { maximumFractionDigits: 9 });
  return (
    <div className="dx-widget panel">
      <label className="field"><span>What each player stakes, in SOL</span>
        <input className="input" type="number" min={0.000001} step={0.001} value={stake} onChange={(e) => setStake(Math.max(0, Number(e.target.value) || 0))} />
      </label>
      <dl className="facts">
        <div><dt>Pot, both stakes</dt><dd>{sol(pot)} SOL</dd></div>
        <div><dt>Fee to the treasury, 2.5%</dt><dd>{sol(fee)} SOL</dd></div>
        <div><dt>The winner gets</dt><dd>{sol(winner)} SOL</dd></div>
        <div><dt>Won</dt><dd className="up">+{sol(winner - stake)} SOL</dd></div>
        <div><dt>Lost</dt><dd className="down">-{sol(stake)} SOL</dd></div>
      </dl>
      <p className="muted">Solana’s own fee for your deposit comes on top. It is small.</p>
    </div>
  );
}
