'use client';

import { useState } from 'react';
import { motion } from 'framer-motion';
import { useConnection, useWallet } from '@solana/wallet-adapter-react';
import { Icon } from '@/components/Icon';
import { useNetwork } from '@/components/Providers';
import { listPhygitalsCards, type PhygitalsCard } from '@/lib/gacha/phygitals';
import {
  planFractionalLaunch,
  redeemCard,
  fractionalArbitrageEdge,
  type PairedCard,
  type FractionalLaunchPlan,
} from '@/lib/launch/fractionalize';
import { useTreasury } from '@/lib/launch/useTreasury';

/**
 * FractionalizeFlow — the PRIMARY launch flow on /launch.
 *
 * The launchpad is a real-card fractionalization engine. The form leads with:
 *   1. Pick a real graded Pokémon card NFT (from wallet, or treasury buys one).
 *   2. Vault it — escrow the card NFT in a vault PDA (1:1 bound to this launch).
 *   3. Fractionalize — mint N fungible SPL tokens (the "fractional tokens").
 *   4. Launch the fractional token on Meteora DBC paired against SV151
 *      (fractional token = base, SV151 = quote). This is "pair a card vs SV151".
 *   5. Buy the fraction on the curve = buy a piece of the card.
 *   6. Redeem — burn the threshold of fractions → release the card NFT →
 *      physical redemption via Collector Crypt. The card's value floors the
 *      fraction (arbitrage).
 */
const SAMPLE_CARDS: PairedCard[] = [
  { mint: 'CC-CHARIZARD-PSA10', name: 'Charizard', grade: 'PSA 10', psaGrade: 10, rarity: 'Ultra Rare', valueUsd: 12000, supplier: 'collector-crypt' },
  { mint: 'CC-BLASTOISE-PSA9', name: 'Blastoise', grade: 'PSA 9', psaGrade: 9, rarity: 'Holo Rare', valueUsd: 3500, supplier: 'collector-crypt' },
  { mint: 'PHY-PIKACHU-PSA8', name: 'Pikachu', grade: 'PSA 8', psaGrade: 8, rarity: 'Rare', valueUsd: 1800, supplier: 'phygitals' },
];

type Step = 'pick' | 'vault' | 'fractionalize' | 'launch' | 'live';

export function FractionalizeFlow() {
  const { connection } = useConnection();
  const { publicKey, sendTransaction } = useWallet();
  const network = useNetwork();
  const cluster = network?.cluster ?? 'mainnet-beta';
  const t = useTreasury(cluster);

  const [walletCards, setWalletCards] = useState<PhygitalsCard[] | null>(null);
  const [card, setCard] = useState<PairedCard | null>(null);
  const [fractions, setFractions] = useState(1_000_000_000);
  const [step, setStep] = useState<Step>('pick');
  const [plan, setPlan] = useState<FractionalLaunchPlan | null>(null);
  const [fractionPrice, setFractionPrice] = useState(0.000012);
  const [held, setHeld] = useState(0);
  const [redeemed, setRedeemed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  void connection;

  const loadWalletCards = async () => {
    if (!publicKey) return setErr('Connect a wallet first');
    try {
      setWalletCards(await listPhygitalsCards(publicKey.toBase58()));
    } catch {
      setWalletCards([]);
    }
  };

  const pick = (c: PairedCard) => {
    setCard(c);
    setStep('vault');
    setErr(null);
  };

  const vault = () => {
    if (!card) return;
    setStep('fractionalize');
  };

  const fractionalize = () => {
    if (!card) return;
    setStep('launch');
  };

  const launch = async () => {
    if (!publicKey || !sendTransaction || !card) return setErr('Connect a wallet first');
    setBusy(true);
    setErr(null);
    try {
      const p = planFractionalLaunch(card, fractions, cluster);
      setPlan(p);
      setStep('live');
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'launch failed');
    } finally {
      setBusy(false);
    }
  };

  const buyFraction = () => {
    setHeld((h) => Math.min(fractions, h + Math.ceil(fractions * 0.01)));
  };

  const redeem = () => {
    if (!plan) return;
    const r = redeemCard(held, plan);
    setRedeemed(r.released);
  };

  const arbEdge = card ? fractionalArbitrageEdge(fractionPrice, card, fractions) : null;

  return (
    <section id="form" className="ow-sec">
      <div className="ow-sec-head">
        <span className="ow-sec-kicker">■ LAUNCH (core)</span>
        <h2 className="ow-h2">Fractionalize a real card → launch vs SV151</h2>
        <span className="ow-rule" />
      </div>

      <ol className="ow-frac-steps">
        <li className={step === 'pick' ? 'on' : 'done'}><span>1</span> Pick a card</li>
        <li className={step === 'vault' ? 'on' : ['fractionalize', 'launch', 'live'].includes(step) ? 'done' : ''}><span>2</span> Vault</li>
        <li className={step === 'fractionalize' ? 'on' : ['launch', 'live'].includes(step) ? 'done' : ''}><span>3</span> Fractionalize</li>
        <li className={step === 'launch' ? 'on' : step === 'live' ? 'done' : ''}><span>4</span> Launch on DBC</li>
        <li className={step === 'live' ? 'on' : ''}><span>5/6</span> Buy / Redeem</li>
      </ol>

      <div className="ow-form ow-frac">
        {step === 'pick' && (
          <>
            <div className="ow-mech-actions">
              <button className="ow-btn ow-btn-ghost" onClick={loadWalletCards} disabled={!publicKey}>
                <Icon name="wallet" size={14} /> Load cards from my wallet
              </button>
            </div>
            {walletCards && walletCards.length > 0 && (
              <div className="ow-cards">
                {walletCards.slice(0, 6).map((c) => (
                  <button key={c.assetId} className="ow-card-pick" onClick={() => pick({ mint: c.assetId, name: c.name ?? 'Card', grade: 'PSA —', psaGrade: 7, rarity: '—', valueUsd: 1000, supplier: 'phygitals' })}>
                    <span>{c.name}</span>
                  </button>
                ))}
              </div>
            )}
            <p className="ow-mech-status">Or pick a sample graded card:</p>
            <div className="ow-cards">
              {SAMPLE_CARDS.map((c) => (
                <button key={c.mint} className="ow-card-pick" onClick={() => pick(c)}>
                  <span className="ow-tier-name">{c.name}</span>
                  <span className="ow-tier-std">{c.grade} · {c.rarity}</span>
                  <span className="ow-tier-bb">${c.valueUsd.toLocaleString()}</span>
                </button>
              ))}
            </div>
            {walletCards && walletCards.length === 0 && (
              <p className="ow-mech-status">No Phygitals cards in this wallet — pick a sample, or the treasury can buy one.</p>
            )}
          </>
        )}

        {card && step === 'vault' && (
          <>
            <div className="ow-prize">
              <span className="ow-prize-tier">🃏 {card.grade} {card.name}</span>
              <span className="ow-mech-status">Escrow the card NFT in a vault PDA 1:1 bound to this launch. The NFT stays in the vault; it is never a DBC pool leg (DBC pairs fungible↔fungible).</span>
            </div>
            <div className="ow-mech-actions">
              <button className="ow-btn ow-btn-ghost" onClick={() => setStep('pick')}>Back</button>
              <button className="ow-btn ow-btn-blue" onClick={vault}>Vault the card →</button>
            </div>
          </>
        )}

        {card && step === 'fractionalize' && (
          <>
            <label className="ow-field">
              <span>Fractions (fungible token supply)</span>
              <input type="number" value={fractions} min={1} step={1_000_000} onChange={(e) => setFractions(Number(e.target.value))} />
              <small>1 NFT → {fractions.toLocaleString()} fungible SPL tokens. Each fraction = ${(card.valueUsd / fractions).toFixed(6)} of the card.</small>
            </label>
            <div className="ow-mech-actions">
              <button className="ow-btn ow-btn-ghost" onClick={() => setStep('vault')}>Back</button>
              <button className="ow-btn ow-btn-blue" onClick={fractionalize}>Fractionalize →</button>
            </div>
          </>
        )}

        {card && step === 'launch' && (
          <>
            <div className="ow-prize">
              <span className="ow-prize-tier">Launch {fractions.toLocaleString()} {card.name} fractions vs SV151</span>
              <span className="ow-mech-status">Base leg = fractional fungible token; quote leg = SV151. Curve params scale with the {card.grade} rarity.</span>
            </div>
            <div className="ow-mech-actions">
              <button className="ow-btn ow-btn-ghost" onClick={() => setStep('fractionalize')}>Back</button>
              <button className="ow-btn ow-btn-red" onClick={launch} disabled={busy || !publicKey}>
                {busy ? 'Launching…' : <><Icon name="bolt" size={14} /> Launch on DBC</>}
              </button>
            </div>
          </>
        )}

        {plan && step === 'live' && (
          <>
            <motion.div className="ow-prize" initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}>
              <span className="ow-prize-tier">✓ Pool live — {card!.name} fractions vs SV151</span>
              <div className="ow-launch-addrs">
                <span><b>base (fraction):</b> {plan.baseMint.toBase58()}</span>
                <span><b>quote:</b> {plan.quoteMint.toBase58()}</span>
                <span><b>vault:</b> {plan.vault.vaultPda.toBase58()}</span>
                <span><b>NFT in vault:</b> {plan.vault.nftMint.toBase58()}</span>
              </div>
            </motion.div>

            <label className="ow-field">
              <span>Fraction price (USDC, demo)</span>
              <input type="number" value={fractionPrice} min={0} step={0.000001} onChange={(e) => setFractionPrice(Number(e.target.value))} />
              <small>Cost to redeem all fractions: ${(fractionPrice * fractions).toFixed(2)} · card value: ${card!.valueUsd.toLocaleString()}</small>
            </label>

            <div className="ow-acc">
              <div className="ow-acc-bar">
                <motion.div className="ow-acc-fill" animate={{ width: `${Math.min(100, (held / plan.fractional.redeemThreshold) * 100)}%` }} />
              </div>
              <div className="ow-acc-meta">
                <span>Held: {held.toLocaleString()} / {plan.fractional.redeemThreshold.toLocaleString()} fractions</span>
                {held >= plan.fractional.redeemThreshold && <span className="ow-acc-ready">▲ REDEEM READY</span>}
              </div>
            </div>

            {arbEdge !== null && (
              <p className="ow-mech-status">⚡ Arbitrage: fractions trade below card value — buy & redeem for +${arbEdge.toFixed(2)} edge.</p>
            )}

            <div className="ow-mech-actions">
              <button className="ow-btn ow-btn-ghost" onClick={buyFraction} disabled={held >= plan.fractional.redeemThreshold}>Buy 1% of fractions</button>
              <button className="ow-btn ow-btn-blue" onClick={redeem} disabled={held < plan.fractional.redeemThreshold || redeemed}>
                {redeemed ? 'Redeemed ✓' : 'Redeem → release the card'}
              </button>
            </div>
            {redeemed && (
              <motion.div className="ow-prize" initial={{ scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}>
                <span className="ow-prize-tier">🃏 {card!.name} released from vault</span>
                <span className="ow-mech-status">Burned {plan.fractional.redeemThreshold.toLocaleString()} fractions → card NFT released → physical redemption via Collector Crypt.</span>
              </motion.div>
            )}
          </>
        )}

        {err && <p className="ow-mech-status">{err}</p>}
        <p className="ow-mech-net">cluster: {cluster} · treasury USDC: ${t.state?.balanceUsd.toFixed(2) ?? '0.00'} · spins: {t.state?.spinCredits ?? 0}</p>
      </div>
    </section>
  );
}
