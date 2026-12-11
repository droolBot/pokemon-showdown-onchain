'use client';

import { useState } from 'react';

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
  const [graded, setGraded] = useState(false);
  const [grade, setGrade] = useState(10);
  const [year, setYear] = useState(1999);
  const [owner, setOwner] = useState(false);
  const g = graded ? grade : 5;
  const parts: [string, number][] = [
    ['Rarity base', RARITY[rarity]![1]],
    ['Grade bonus', Math.floor((g / 10) * 8)],
    ['Tier bonus', TIER[tier]![1]],
    ['Vintage bonus', year < 2000 ? 6 : year < 2003 ? 3 : 0],
    ['Owner bonus', owner ? 2 : 0],
  ];
  const level = Math.max(1, Math.min(100, parts.reduce((s, p) => s + p[1], 0)));
  const ivFloor = Math.max(0, Math.min(31, Math.floor((g / 10) * 20)));
  return (
    <div className="dx-widget">
      <div className="dx-w-grid">
        <label>Rarity
          <select value={rarity} onChange={(e) => setRarity(Number(e.target.value))}>
            {RARITY.map((r, i) => <option key={r[0]} value={i}>{r[0]} ({r[1]})</option>)}
          </select>
        </label>
        <label>Tier
          <select value={tier} onChange={(e) => setTier(Number(e.target.value))}>
            {TIER.map((t, i) => <option key={t[0]} value={i}>{t[0]} (+{t[1]})</option>)}
          </select>
        </label>
        <label>Year: {year}
          <input type="range" min={1996} max={2026} value={year} onChange={(e) => setYear(Number(e.target.value))} />
        </label>
      </div>
      <div className="dx-w-row">
        <label className="dx-w-check"><input type="checkbox" checked={graded} onChange={(e) => setGraded(e.target.checked)} /> Graded</label>
        <label className="dx-w-check" style={{ opacity: graded ? 1 : 0.45 }}>Grade: {grade}
          <input type="range" min={1} max={10} value={grade} disabled={!graded} onChange={(e) => setGrade(Number(e.target.value))} />
        </label>
        <label className="dx-w-check"><input type="checkbox" checked={owner} onChange={(e) => setOwner(e.target.checked)} /> Owner card (Misty&apos;s, Team Rocket&apos;s, Dark)</label>
      </div>
      <div className="dx-w-bars">
        {parts.map(([label, v]) => (
          <div key={label}>
            <span>{label}</span>
            <i style={{ width: `${v}%`, minWidth: v ? 4 : 0 }} />
            <b>{label === 'Rarity base' ? v : `+${v}`}</b>
          </div>
        ))}
      </div>
      <div className="dx-w-row">
        <p className="dx-w-big">Level <strong>{level}</strong></p>
        <p className="dx-w-note">IV floor: {ivFloor} (each stat rolls {ivFloor} to 31)</p>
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
    <div className="dx-widget">
      <div className="dx-w-steps">
        {STEPS.map((s, i) => (
          <button key={s.label} type="button" onClick={() => setActive(i)} className={i === active ? 'on' : i > active ? 'later' : undefined}>
            <small>Step {i + 1}</small>
            <strong>{s.label}</strong>
          </button>
        ))}
      </div>
      <p className="dx-w-detail">{STEPS[active]!.detail}</p>
      <div className="dx-w-row">
        <button type="button" className="dx-w-btn" disabled={active === 0} onClick={() => setActive(active - 1)}>Back</button>
        <button type="button" className="dx-w-btn" disabled={active === STEPS.length - 1} onClick={() => setActive(active + 1)}>Next</button>
      </div>
    </div>
  );
}

export function PayoutCalculator() {
  const [stake, setStake] = useState(0.002);
  const L = 1_000_000_000;
  const lamports = Math.round(stake * L);
  const pot = lamports * 2;
  const fee = Math.floor((pot * 250) / 10_000);
  const payout = pot - fee;
  const sol = (n: number) => (n / L).toLocaleString(undefined, { maximumFractionDigits: 9 });
  return (
    <div className="dx-widget">
      <label className="dx-w-field">Stake per player (SOL)
        <input type="number" min={0.000001} step={0.001} value={stake} onChange={(e) => setStake(Math.max(0, Number(e.target.value) || 0))} />
      </label>
      <dl className="dx-w-sum">
        <div><dt>Pot (both stakes)</dt><dd>{sol(pot)} SOL</dd></div>
        <div><dt>Fee to treasury (2.5%)</dt><dd>{sol(fee)} SOL</dd></div>
        <div><dt>Winner receives</dt><dd>{sol(payout)} SOL</dd></div>
        <div><dt>Winner&apos;s gain</dt><dd>+{sol(payout - lamports)} SOL</dd></div>
        <div><dt>Loser&apos;s loss</dt><dd>-{sol(lamports)} SOL</dd></div>
      </dl>
      <p className="dx-w-note">Network fees for your own deposit transaction are extra and small.</p>
    </div>
  );
}
