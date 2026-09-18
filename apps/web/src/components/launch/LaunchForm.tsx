'use client';

import { useState } from 'react';
import { motion } from 'framer-motion';
import { useConnection, useWallet } from '@solana/wallet-adapter-react';
import { Icon } from '@/components/Icon';
import { useNetwork } from '@/components/Providers';
import {
  getDbcClient,
  getQuoteMint,
  getLaunchpadConfig,
  hasLaunchpadConfig,
  buildLaunchTransaction,
  type LaunchTokenResult,
} from '@/lib/meteora/dbc';

/**
 * Product `/launch` form — name / symbol / metadata URI only. Curve, supply,
 * and fee policy live on the one launchpad DBC PoolConfig (`NEXT_PUBLIC_DBC_CONFIG`).
 * Builds `client.creator.createPool`, partial-signs the in-browser base-mint
 * Keypair, then `sendRawTransaction` after the wallet signs.
 */
export function LaunchForm({
  embedded = false,
  defaultName = '',
  defaultSymbol = '',
  // defaultSupply / defaultInitMcap / defaultGradMcap / defaultFeeBps belong
  // on the shared PoolConfig, not the per-token form:
  // defaultSupply = 1_000_000_000_000,
  // defaultInitMcap = 5_000,
  // defaultGradMcap = 100_000,
  // defaultFeeBps = 100,
}: {
  embedded?: boolean;
  defaultName?: string;
  defaultSymbol?: string;
}) {
  const { connection } = useConnection();
  const { publicKey, signTransaction } = useWallet();
  const network = useNetwork();
  const cluster = network?.cluster ?? 'mainnet-beta';

  const [name, setName] = useState(defaultName);
  const [symbol, setSymbol] = useState(defaultSymbol);
  const [uri, setUri] = useState('https://arweave.net/your-metadata.json');
  // const [supply, setSupply] = useState(defaultSupply);
  // const [initMcap, setInitMcap] = useState(defaultInitMcap);
  // const [gradMcap, setGradMcap] = useState(defaultGradMcap);
  // const [feeBps, setFeeBps] = useState(defaultFeeBps);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<LaunchTokenResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  const quoteMint = getQuoteMint(cluster);
  const configReady = hasLaunchpadConfig();

  const launch = async () => {
    setError(null);
    setResult(null);
    if (!configReady) {
      setError('Launchpad DBC config is not set (NEXT_PUBLIC_DBC_CONFIG).');
      return;
    }
    if (!publicKey || !signTransaction) {
      setError('Connect a wallet first');
      return;
    }
    if (!name.trim() || !symbol.trim()) {
      setError('Name and symbol are required');
      return;
    }
    setBusy(true);
    try {
      const config = getLaunchpadConfig();
      const client = getDbcClient(connection);
      const { transaction, baseMint, pool } = await buildLaunchTransaction(client, {
        name,
        symbol,
        uri,
        payer: publicKey,
        quoteMint,
        config,
        connection,
      });
      const signed = await signTransaction(transaction);
      const raw = signed.serialize();
      const sig = await connection.sendRawTransaction(raw, { skipPreflight: false });
      await connection.confirmTransaction(
        {
          signature: sig,
          blockhash: transaction.recentBlockhash!,
          lastValidBlockHeight: transaction.lastValidBlockHeight!,
        },
        'confirmed',
      );
      setResult({ signature: sig, config, baseMint, pool });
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
        <h2 className="ow-h2">{embedded ? 'Launch this mechanic vs SV151' : 'Launch a token · paired vs SV151'}</h2>
        <span className="ow-rule" />
      </div>

      {!configReady && (
        <p className="ow-empty">
          Launchpad DBC config is not set. Operators create the partner PoolConfig
          once (<code>POST /api/launch/config</code> or{' '}
          <code>apps/web/scripts/create-launchpad-config.ts</code>) and set{' '}
          <code>NEXT_PUBLIC_DBC_CONFIG</code> to that pubkey, then rebuild. This
          form uses the shared config via <code>createPool</code> — it will not
          send a transaction until the env is set.
        </p>
      )}

      {configReady && !publicKey && (
        <p className="ow-empty">
          Connect a wallet to submit createPool. This form uses the launchpad DBC
          config. Name and symbol are required.
        </p>
      )}

      {configReady && (
      <div className="ow-form">
        <label className="ow-field">
          <span>Name</span>
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Ember Fox" />
        </label>
        <label className="ow-field">
          <span>Symbol</span>
          <input value={symbol} onChange={(e) => setSymbol(e.target.value.toUpperCase())} placeholder="e.g. FOX" maxLength={10} />
        </label>
        <label className="ow-field">
          <span>Metadata URI</span>
          <input value={uri} onChange={(e) => setUri(e.target.value)} />
        </label>

        {/* Per-launch supply / init mcap / grad mcap / fee sliders belong on the
            one PoolConfig, not this form:
        <div className="ow-form-row">
          <label className="ow-field">
            <span>Total supply</span>
            <input type="number" value={supply} min={1} step={1_000_000} onChange={(e) => setSupply(Number(e.target.value))} />
          </label>
          <label className="ow-field">
            <span>Initial mcap (SV151)</span>
            <input type="number" value={initMcap} min={1} step={500} onChange={(e) => setInitMcap(Number(e.target.value))} />
          </label>
          <label className="ow-field">
            <span>Graduation mcap (SV151)</span>
            <input type="number" value={gradMcap} min={1} step={5000} onChange={(e) => setGradMcap(Number(e.target.value))} />
          </label>
        </div>
        <label className="ow-field">
          <span>Trading fee</span>
          <input type="range" min={25} max={9900} step={25} value={feeBps} onChange={(e) => setFeeBps(Number(e.target.value))} />
          <small>{feeBps / 100}% per swap (50% to creator → funds mechanics)</small>
        </label>
        */}

        <p className="ow-mech-net">uses the launchpad DBC config</p>

        <div className="ow-mech-actions">
          <button className="ow-btn ow-btn-red" onClick={launch} disabled={busy || !publicKey}>
            {busy ? 'Launching…' : <><Icon name="bolt" size={16} /> Launch on DBC</>}
          </button>
        </div>

        {error && <p className="ow-mech-status ow-status-err">{error}</p>}

        {result && (
          <motion.div className="ow-prize" initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}>
            <span className="ow-prize-tier">✓ Pool live</span>
            <div className="ow-launch-addrs">
              <span><b>signature:</b> {result.signature}</span>
              <span><b>config:</b> {result.config.toBase58()}</span>
              <span><b>baseMint:</b> {result.baseMint.toBase58()}</span>
              <span><b>pool:</b> {result.pool.toBase58()}</span>
            </div>
          </motion.div>
        )}

        <p className="ow-mech-net">
          cluster: {cluster} · quote mint: {quoteMint.toBase58()}
          {configReady ? ` · config: ${getLaunchpadConfig().toBase58()}` : ''}
        </p>
      </div>
      )}
    </section>
  );
}
