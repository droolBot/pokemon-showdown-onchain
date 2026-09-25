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
import { DEMO_GRADED_CARDS } from '@/lib/launch/launchCard';
import { useTreasury } from '@/lib/launch/useTreasury';
import { Transaction } from '@solana/web3.js';
// Browser mint keypairs are closed. The old import built the pool in the client:
// import { buildLaunchTransaction, getDbcClient, getLaunchpadConfig, getQuoteMint } from '@/lib/meteora/dbc';

/**
 * FractionalizeFlow — vault a card, mint fractions, launch vs SV151.
 * Used on `/launch-lab/fractionalize`. Equal weight with every other mechanic.
 */
const SAMPLE_CARDS: PairedCard[] = DEMO_GRADED_CARDS;

type Step = 'pick' | 'vault' | 'fractionalize' | 'launch' | 'live';

export function FractionalizeFlow({ embedded = false }: { embedded?: boolean }) {
  const { connection } = useConnection();
  const { publicKey, signTransaction } = useWallet();
  // sendTransaction used to submit a client-built pool tx:
  // const { publicKey, sendTransaction } = useWallet();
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
  const [dbcSig, setDbcSig] = useState<string | null>(null);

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
    if (!publicKey || !signTransaction || !card) return setErr('Connect a wallet first');
    setBusy(true);
    setErr(null);
    setDbcSig(null);
    try {
      const p = planFractionalLaunch(card, fractions, cluster);
      try {
        if (!signTransaction) throw new Error('Connect a wallet that can sign');
        const prep = await fetch('/api/launch/prepare', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            name: `${card.name} Fractions`.slice(0, 32),
            symbol: card.name.replace(/[^a-z0-9]/gi, '').slice(0, 10).toUpperCase() || 'FRAC',
            description: `Fractions of ${card.name}`,
            payer: publicKey.toBase58(),
            devBuy: '0',
          }),
        });
        const prepared = (await prep.json()) as { tx?: string; mint?: string; error?: string };
        if (!prep.ok || !prepared.tx || !prepared.mint) throw new Error(prepared.error || 'prepare failed');
        const signed = await signTransaction(Transaction.from(Buffer.from(prepared.tx, 'base64')));
        const submit = await fetch('/api/launch/submit', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            mint: prepared.mint,
            signedTx: Buffer.from(signed.serialize()).toString('base64'),
          }),
        });
        const done = (await submit.json()) as { signature?: string; error?: string };
        if (!submit.ok || !done.signature) throw new Error(done.error || 'submit failed');
        setDbcSig(done.signature);
        // p.baseMint is a PublicKey on the demo plan. The live mint is the
        // signature's companion on the coin page (`/token/${prepared.mint}`).
        // p.baseMint = new PublicKey(prepared.mint);
        void prepared.mint;
        void connection;
      } catch (e) {
        setErr(
          e instanceof Error
            ? `${e.message} — demo plan still loaded (DAMM v2 / DBC may be unavailable on this cluster).`
            : 'DBC launch failed; demo plan still loaded.',
        );
      }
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
    <section id="form" className={embedded ? 'ow-frac-embed' : 'ow-sec'}>
      {!embedded && (
        <div className="ow-sec-head">
          <span className="ow-sec-kicker">■ FRACTIONALIZE</span>
          <h2 className="ow-h2">Fractionalize a real card → launch vs SV151</h2>
          <span className="ow-rule" />
        </div>
      )}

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
            {!publicKey && (
              <p className="ow-empty">Connect a wallet to load Phygitals cards from DAS, or pick a sample graded card below to walk the flow.</p>
            )}
            <div className="ow-mech-actions">
              <button className="ow-btn ow-btn-ghost" onClick={loadWalletCards} disabled={!publicKey}>
                <Icon name="wallet" size={14} /> Load cards from my wallet
              </button>
            </div>
            {walletCards && walletCards.length > 0 && (
              <div className="ow-cards">
                {walletCards.slice(0, 6).map((c) => (
                  <button key={c.assetId} className="ow-card-pick" onClick={() => pick({ mint: c.assetId, name: c.name ?? 'Card', grade: 'PSA —', psaGrade: 7, rarity: '—', valueUsd: 1000, supplier: 'phygitals', image: c.image })}>
                    {c.image && <img src={c.image} alt={c.name} />}
                    <span>{c.name}</span>
                  </button>
                ))}
              </div>
            )}
            <p className="ow-mech-status">Or pick a sample graded card (official TCG art):</p>
            <div className="ow-cards">
              {SAMPLE_CARDS.map((c) => (
                <button key={c.mint} className="ow-card-pick" onClick={() => pick(c)}>
                  {c.image && <img src={c.image} alt={c.name} />}
                  <span className="ow-tier-name">{c.name}</span>
                  <span className="ow-tier-std">{c.grade} · {c.rarity}</span>
                  <span className="ow-tier-bb">${c.valueUsd.toLocaleString()}</span>
                </button>
              ))}
            </div>
            {walletCards && walletCards.length === 0 && (
              <p className="ow-empty">No Phygitals cards in this wallet — pick a sample, or buy one into the treasury on this page.</p>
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
                {dbcSig && <span><b>signature:</b> {dbcSig}</span>}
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

        {err && <p className="ow-mech-status ow-status-err">{err}</p>}
        <p className="ow-mech-net">cluster: {cluster} · treasury USDC: ${t.state?.balanceUsd.toFixed(2) ?? '0.00'} · spins: {t.state?.spinCredits ?? 0}</p>
      </div>
    </section>
  );
}
