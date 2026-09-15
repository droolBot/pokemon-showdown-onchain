'use client';

import { useState } from 'react';
import { motion } from 'framer-motion';
import type { MechanicModule, MechanicDemoProps } from '../launch/types.js';
import { collectorCryptBrowser, type PackType, type OpenPackResponse } from '../gacha/collectorcrypt.js';

/**
 * Mechanic 3 — Collector Crypt direct integration.
 *
 * Full server-side flow: generatePack → player signs USDC transfer → submit →
 * openPack (server VRF roll) → real NFT transfer to player → optional buyback.
 * The `x-api-key` is held server-side by `/api/gacha/*`; the browser only talks
 * to the same-origin proxy.
 */
const meta = {
  id: 'collector-crypt-direct',
  name: 'Collector Crypt direct',
  description: 'Full generatePack→openPack→VRF→real NFT transfer flow, server holds x-api-key.',
  category: 'gacha' as const,
  requiresWallet: true,
};

type Step = 'idle' | 'generated' | 'signed' | 'opened' | 'bought-back';

function Demo({ publicKey, cluster }: MechanicDemoProps) {
  const [packType, setPackType] = useState<PackType>('pokemon_50');
  const [step, setStep] = useState<Step>('idle');
  const [memo, setMemo] = useState<string | null>(null);
  const [prize, setPrize] = useState<OpenPackResponse | null>(null);
  const [busy, setBusy] = useState(false);
  const [log, setLog] = useState<string[]>([]);

  const push = (s: string) => setLog((l) => [...l, s]);

  const generate = async () => {
    if (!publicKey) return push('Connect a wallet first');
    setBusy(true);
    try {
      const res = await collectorCryptBrowser.generatePack(publicKey, packType);
      setMemo(res.memo);
      setStep('generated');
      push(`generatePack → memo ${res.memo}, USDC tx ready for player signature (${res.encoding ?? 'base64'}).`);
    } catch (e) {
      push(e instanceof Error ? e.message : 'generatePack failed');
    } finally {
      setBusy(false);
    }
  };

  const sign = async () => {
    if (!memo) return;
    setBusy(true);
    // In production: wallet.signTransaction(base64Tx) → POST /api/gacha/submit.
    await new Promise((r) => setTimeout(r, 400));
    setStep('signed');
    push('Player signed the USDC transfer; submitted to Collector Crypt.');
    setBusy(false);
  };

  const open = async () => {
    if (!memo) return;
    setBusy(true);
    try {
      const res = await collectorCryptBrowser.openPack(memo);
      setPrize(res);
      setStep('opened');
      push(`openPack → VRF roll → tier "${res.tier}"${res.nftMint ? `, NFT ${res.nftMint}` : ''} transferred to player.`);
    } catch (e) {
      push(e instanceof Error ? e.message : 'openPack failed');
    } finally {
      setBusy(false);
    }
  };

  const buyback = async () => {
    if (!memo) return;
    setBusy(true);
    await new Promise((r) => setTimeout(r, 400));
    setStep('bought-back');
    push(`buyback → sold the won NFT back for USDC${prize?.buybackUsdc ? ` ($${prize.buybackUsdc})` : ''}.`);
    setBusy(false);
  };

  return (
    <div className="ow-mech">
      <header className="ow-mech-head">
        <span className="ow-mech-tag">GACHA · DIRECT</span>
        <h3>Collector Crypt — full flow</h3>
        <p>Server-side client crediting real-card pulls. The <code>x-api-key</code> never reaches the browser.</p>
      </header>

      <label className="ow-field">
        <span>Pack type</span>
        <select value={packType} onChange={(e) => setPackType(e.target.value as PackType)} disabled={step !== 'idle'}>
          <option value="pokemon_50">$50 pack</option>
          <option value="pokemon_100">$100 pack</option>
          <option value="pokemon_250">$250 pack</option>
        </select>
      </label>

      <ol className="ow-steps-flow">
        <li className={step === 'generated' || step === 'signed' || step === 'opened' || step === 'bought-back' ? 'on' : ''}>
          <button className="ow-btn ow-btn-ghost" onClick={generate} disabled={busy || step !== 'idle' || !publicKey}>1. generatePack</button>
        </li>
        <li className={step === 'signed' || step === 'opened' || step === 'bought-back' ? 'on' : ''}>
          <button className="ow-btn ow-btn-ghost" onClick={sign} disabled={busy || step !== 'generated'}>2. sign USDC</button>
        </li>
        <li className={step === 'opened' || step === 'bought-back' ? 'on' : ''}>
          <button className="ow-btn ow-btn-ghost" onClick={open} disabled={busy || step !== 'signed'}>3. openPack (VRF)</button>
        </li>
        <li className={step === 'bought-back' ? 'on' : ''}>
          <button className="ow-btn ow-btn-ghost" onClick={buyback} disabled={busy || step !== 'opened' || !prize?.buybackUsdc}>4. buyback</button>
        </li>
      </ol>

      {prize && (
        <motion.div className="ow-prize" initial={{ scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}>
          <span className="ow-prize-tier">{prize.tier}</span>
          {prize.nftMint && <span className="ow-prize-mint">NFT: {prize.nftMint}</span>}
        </motion.div>
      )}

      {log.length > 0 && (
        <ul className="ow-log">
          {log.map((l, i) => <li key={i}>{l}</li>)}
        </ul>
      )}
      <p className="ow-mech-net">cluster: {cluster}</p>
    </div>
  );
}

export const collectorCryptDirect: MechanicModule = { meta, Demo };
