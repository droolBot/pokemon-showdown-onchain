'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { motion } from 'framer-motion';
import { useWallet } from '@solana/wallet-adapter-react';
import { Transaction } from '@solana/web3.js';
import { Icon } from '@/components/Icon';
import { normalizeTarget, RESERVE_FEE_BPS } from '@/lib/launch/cardReserve';
import { PAD_ON_DEVNET, QUOTE_SYMBOL } from '@/lib/launch/cluster';

type Status = {
  configSet: boolean;
  config: string | null;
  cluster: string;
  quoteMint: string;
  initialMarketCap: number;
  migrationMarketCap: number;
  supply: number;
  message: string | null;
  sv151Usd: number | null;
};

type Prepared = { tx: string; mint: string; pool: string; config: string };

/**
 * Product `/launch` form — wallet signs, the server builds createPool against
 * the shared SV151 PoolConfig. Mint keypairs are not created in the browser.
 */
export function LaunchForm({
  embedded = false,
  defaultName = '',
  defaultSymbol = '',
  // defaultSupply / defaultInitMcap / defaultGradMcap / defaultFeeBps belong
  // on the shared PoolConfig, not the per-token form:
  // defaultSupply = 1_000_000_000,
  // defaultInitMcap = 8567.497619440008,
  // defaultGradMcap = 228466.60318506687,
  // defaultFeeBps = 400,
}: {
  embedded?: boolean;
  defaultName?: string;
  defaultSymbol?: string;
}) {
  const { publicKey, signTransaction } = useWallet();
  const [status, setStatus] = useState<Status | null>(null);
  const [name, setName] = useState(defaultName);
  const [symbol, setSymbol] = useState(defaultSymbol);
  const [reserveTarget, setReserveTarget] = useState('');
  const [description, setDescription] = useState('');
  const [website, setWebsite] = useState('');
  const [twitter, setTwitter] = useState('');
  const [telegram, setTelegram] = useState('');
  const [devBuy, setDevBuy] = useState('');
  const [image, setImage] = useState('');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ signature: string; mint: string; pool: string } | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch('/api/launch/status')
      .then((r) => r.json())
      .then((body: Status) => setStatus(body))
      .catch(() => setStatus(null));
  }, []);

  const configReady = Boolean(status?.configSet);

  const onImage = (file: File | undefined) => {
    setError(null);
    if (!file) {
      setImage('');
      return;
    }
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      setError('Use a PNG, JPG, or WEBP file.');
      return;
    }
    if (file.size > 800_000) {
      setError('Images must be 800KB or smaller.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => setImage(typeof reader.result === 'string' ? reader.result : '');
    reader.readAsDataURL(file);
  };

  const launch = async () => {
    setError(null);
    setResult(null);
    if (!configReady) {
      setError(status?.message ?? 'Launchpad DBC config is not set (NEXT_PUBLIC_DBC_CONFIG).');
      return;
    }
    if (!publicKey || !signTransaction) {
      setError('Connect a wallet first');
      return;
    }
    if (!name.trim() || !symbol.trim()) {
      setError('Name and ticker are required');
      return;
    }
    if (!normalizeTarget(reserveTarget)) {
      setError('Pick the Pokémon whose card this coin collects (e.g. Charizard)');
      return;
    }
    setBusy(true);
    try {
      const prep = await fetch('/api/launch/prepare', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          name: name.trim(),
          symbol: symbol.trim(),
          description,
          image,
          website,
          twitter,
          telegram,
          devBuy: devBuy.trim() || '0',
          reserveTarget: reserveTarget.trim(),
          payer: publicKey.toBase58(),
        }),
      });
      const prepared = (await prep.json()) as Prepared & { error?: string };
      if (!prep.ok) throw new Error(prepared.error || 'could not prepare the pool');
      const tx = Transaction.from(Buffer.from(prepared.tx, 'base64'));
      const signed = await signTransaction(tx);
      const submit = await fetch('/api/launch/submit', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          mint: prepared.mint,
          signedTx: Buffer.from(signed.serialize()).toString('base64'),
        }),
      });
      const done = (await submit.json()) as { signature?: string; mint?: string; pool?: string; error?: string };
      if (!submit.ok || !done.signature) throw new Error(done.error || 'pool transaction failed');
      setResult({ signature: done.signature, mint: done.mint || prepared.mint, pool: done.pool || prepared.pool });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'launch failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section id="form" className="ow-sec">
      <div className="ow-sec-head">
        <span className="ow-sec-kicker">■ DBC LAUNCH</span>
        <h2 className="ow-h2">{embedded ? `Launch this mechanic vs ${QUOTE_SYMBOL}` : `Launch a token · paired vs ${QUOTE_SYMBOL}`}</h2>
        <span className="ow-rule" />
      </div>

      {!status && <p className="ow-empty">Checking the launchpad config…</p>}

      {status && !configReady && (
        <p className="ow-empty">
          Launches aren&apos;t open yet. You can fill in the form and preview your curve — the launch
          button switches on as soon as the pool goes live.
        </p>
      )}

      {configReady && !publicKey && (
        <p className="ow-empty">Connect a mainnet wallet. You sign the pool transaction; the server builds it.</p>
      )}

      <div className="ow-form">
        <label className="ow-field">
          <span>Name</span>
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Ember Fox" maxLength={32} />
        </label>
        <label className="ow-field">
          <span>Ticker</span>
          <input value={symbol} onChange={(e) => setSymbol(e.target.value.toUpperCase())} placeholder="e.g. FOX" maxLength={10} />
        </label>
        <label className="ow-field">
          <span>Reserve card · Pokémon</span>
          <input value={reserveTarget} onChange={(e) => setReserveTarget(e.target.value)} placeholder="e.g. Charizard" maxLength={24} />
          <small>
            {RESERVE_FEE_BPS / 100}% of the trading fees your coin earns automatically buy the cheapest{PAD_ON_DEVNET ? '' : ' graded'}{' '}
            {reserveTarget.trim() || 'Pokémon'} card on the {PAD_ON_DEVNET ? 'devnet card market' : 'Magic Eden (Collector Crypt)'} and lock it in the coin&apos;s reserve.
            Buyers just get the token — the reserve is public on the coin page.
          </small>
        </label>
        <label className="ow-field">
          <span>Description</span>
          <textarea value={description} onChange={(e) => setDescription(e.target.value)} maxLength={500} rows={3} placeholder="What is this coin?" />
        </label>
        <label className="ow-field">
          <span>Image</span>
          <input type="file" accept="image/png,image/jpeg,image/webp" onChange={(e) => onImage(e.target.files?.[0])} />
          <small>PNG, JPG, or WEBP · up to 800KB</small>
        </label>
        <div className="ow-form-row">
          <label className="ow-field">
            <span>Website</span>
            <input value={website} onChange={(e) => setWebsite(e.target.value)} placeholder="https://" />
          </label>
          <label className="ow-field">
            <span>X</span>
            <input value={twitter} onChange={(e) => setTwitter(e.target.value)} placeholder="https://" />
          </label>
          <label className="ow-field">
            <span>Telegram</span>
            <input value={telegram} onChange={(e) => setTelegram(e.target.value)} placeholder="https://" />
          </label>
        </div>
        <label className="ow-field">
          <span>Optional dev buy ({QUOTE_SYMBOL})</span>
          <input value={devBuy} onChange={(e) => setDevBuy(e.target.value)} inputMode="decimal" placeholder="0" />
          <small>
            Leave empty to launch with no first buy. You need {QUOTE_SYMBOL} in the signing wallet.
            {PAD_ON_DEVNET && <> Devnet: <a href="https://faucet.solana.com" target="_blank" rel="noreferrer">get free test SOL</a>.</>}
          </small>
        </label>

        {/* Per-launch supply / init mcap / grad mcap / fee sliders belong on the
            one PoolConfig, not this form:
        <div className="ow-form-row">
          <label className="ow-field">
            <span>Total supply</span>
            <input type="number" value={supply} />
          </label>
          <label className="ow-field">
            <span>Initial mcap ({QUOTE_SYMBOL})</span>
            <input type="number" value={initMcap} />
          </label>
          <label className="ow-field">
            <span>Graduation mcap ({QUOTE_SYMBOL})</span>
            <input type="number" value={gradMcap} />
          </label>
        </div>
        */}

        <div className="pad-preview">
          <span>Market preview</span>
          <div className="pad-id">
            {image ? <img src={image} alt="" width={48} height={48} /> : <span className="pad-avatar">{(symbol || '??').slice(0, 2)}</span>}
            <span>
              <b>{symbol || 'TICKER'}</b>
              <small>{name || 'Name'} · paired with {QUOTE_SYMBOL}{reserveTarget.trim() ? ` · reserve: ${reserveTarget.trim()} cards` : ''}</small>
            </span>
          </div>
          {description && <p>{description}</p>}
          {status && (
            <small>
              Curve {status.initialMarketCap.toLocaleString()} → {status.migrationMarketCap.toLocaleString()} {QUOTE_SYMBOL}
              · supply {status.supply.toLocaleString()}
              {status.sv151Usd != null ? ` · SV151 $${status.sv151Usd.toFixed(4)}` : ''}
            </small>
          )}
        </div>

        <p className="ow-mech-net">mainnet-beta · shared PoolConfig · server-built createPool</p>

        <div className="ow-mech-actions">
          <button className="ow-btn ow-btn-red" onClick={launch} disabled={busy || !publicKey || !configReady}>
            {busy ? 'Launching…' : <><Icon name="bolt" size={16} /> Launch on DBC</>}
          </button>
        </div>

        {error && <p className="ow-mech-status ow-status-err">{error}</p>}

        {result && (
          <motion.div className="ow-prize" initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}>
            <span className="ow-prize-tier">✓ Pool live</span>
            <div className="ow-launch-addrs">
              <span><b>signature:</b> {result.signature}</span>
              <span><b>pool:</b> {result.pool}</span>
            </div>
            <Link className="ow-btn ow-btn-blue" href={`/token/${result.mint}`}>Open coin</Link>
          </motion.div>
        )}

        <p className="ow-mech-net">
          cluster: mainnet-beta · quote mint: {status?.quoteMint}
          {configReady && status?.config ? ` · config: ${status.config}` : ''}
        </p>
      </div>
    </section>
  );
}
