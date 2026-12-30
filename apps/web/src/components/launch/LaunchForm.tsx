'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useWallet } from '@solana/wallet-adapter-react';
import { Transaction } from '@solana/web3.js';
import { ImagePlus } from 'lucide-react';
import { CopyAddress } from '@/components/CopyAddress';
import { useSession } from '@/components/Providers';
import { Button } from '@/components/ui';
import { shortKey } from '@/components/pad/PadChrome';
import '@/app/launch/launch.css';
import { normalizeTarget, RESERVE_FEE_BPS } from '@/lib/launch/cardReserve';
import { PAD_ON_DEVNET, QUOTE_SYMBOL, solscanUrl } from '@/lib/launch/cluster';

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
  const { signedIn } = useSession();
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
  const [imageError, setImageError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ signature: string; mint: string; pool: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const path = usePathname();

  useEffect(() => {
    fetch('/api/launch/status')
      .then((r) => r.json())
      .then((body: Status) => setStatus(body))
      .catch(() => setStatus(null));
  }, []);

  const configReady = Boolean(status?.configSet);

  const onImage = (file: File | undefined) => {
    setImageError(null);
    if (!file) {
      setImage('');
      return;
    }
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      setImageError('Use a PNG, JPG, or WEBP file.');
      return;
    }
    if (file.size > 800_000) {
      setImageError('Images must be 800KB or smaller.');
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
    <section id="form" className="pad-launch">
      <div className="pad-form">
        <h2>{embedded ? 'Launch a coin with this mechanic' : 'Coin details'}</h2>

        {status && !configReady && (
          <p className="alert">
            Launches aren&apos;t open yet. You can fill in the form and preview your curve — the launch
            button switches on as soon as the pool goes live.
          </p>
        )}

        {configReady && !publicKey && (
          <p className="alert">
            Connect a wallet to launch. You sign the pool transaction; the server builds it.{' '}
            {!signedIn && <Link href={`/login?next=${encodeURIComponent(path ?? '/launch')}`}>Sign in</Link>}
          </p>
        )}

        <div className="pad-form-row is-name">
          <label className="pad-pic" title="PNG, JPG or WEBP, up to 800 KB">
            <input type="file" className="sr-only" accept="image/png,image/jpeg,image/webp" onChange={(e) => onImage(e.target.files?.[0])} />
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {image ? <img src={image} alt="The picture you picked" /> : <><ImagePlus size={24} aria-hidden /><b>Image</b><small>PNG, JPG or WEBP, up to 800 KB</small></>}
          </label>
          <div>
            <label className="pad-field">
              <span>Name</span>
              <input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Ember Fox" maxLength={32} />
            </label>
            <label className="pad-field">
              <span>Ticker</span>
              <input className="input" value={symbol} onChange={(e) => setSymbol(e.target.value.toUpperCase())} placeholder="e.g. FOX" maxLength={10} />
            </label>
          </div>
        </div>
        {imageError && <p className="alert danger" role="alert">{imageError}</p>}
        <label className="pad-field">
          <span>Reserve card</span>
          <input className="input" value={reserveTarget} onChange={(e) => setReserveTarget(e.target.value)} placeholder="e.g. Charizard" maxLength={24} />
          <small>
            {RESERVE_FEE_BPS / 100}% of the trading fees your coin earns automatically buy the cheapest{PAD_ON_DEVNET ? '' : ' graded'}{' '}
            {reserveTarget.trim() || 'Pokémon'} card on the {PAD_ON_DEVNET ? 'devnet card market' : 'Magic Eden (Collector Crypt)'} and lock it in the coin&apos;s reserve.
            Buyers just get the token — the reserve is public on the coin page.
          </small>
        </label>
        <label className="pad-field">
          <span>Description</span>
          <textarea className="input" value={description} onChange={(e) => setDescription(e.target.value)} maxLength={500} rows={3} placeholder="What is this coin?" />
        </label>
        <div className="pad-form-row">
          <label className="pad-field">
            <span>Website</span>
            <input className="input" inputMode="url" value={website} onChange={(e) => setWebsite(e.target.value)} placeholder="https://" />
          </label>
          <label className="pad-field">
            <span>X</span>
            <input className="input" inputMode="url" value={twitter} onChange={(e) => setTwitter(e.target.value)} placeholder="https://" />
          </label>
          <label className="pad-field">
            <span>Telegram</span>
            <input className="input" inputMode="url" value={telegram} onChange={(e) => setTelegram(e.target.value)} placeholder="https://" />
          </label>
        </div>
        <label className="pad-field">
          <span>Optional dev buy ({QUOTE_SYMBOL})</span>
          <input className="input" value={devBuy} onChange={(e) => setDevBuy(e.target.value)} inputMode="decimal" placeholder="0" />
          <small>
            Leave empty to launch with no first buy. You need {QUOTE_SYMBOL} in the signing wallet.
            {PAD_ON_DEVNET && <> Devnet: <a href="https://faucet.solana.com" target="_blank" rel="noreferrer">get free test SOL</a>.</>}
          </small>
        </label>
        {/* supply, starting and graduation market cap and the fee belong on the one PoolConfig, not on this form */}
      </div>

      <aside className="pad-launch-side">
        <div className="pad-preview panel">
          <div className="pad-preview-id">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {image ? <img src={image} alt="" width={64} height={64} /> : <span className="pad-avatar" aria-hidden>{(symbol || '??').slice(0, 2)}</span>}
            <div>
              <h3>{name || 'Name'}</h3>
              <span>{symbol || 'TICKER'}</span>
            </div>
          </div>
          {description && <p>{description}</p>}
          <dl className="facts">
            <div><dt>Paired with</dt><dd>{QUOTE_SYMBOL}</dd></div>
            <div><dt>Reserve</dt><dd>{reserveTarget.trim() ? `${reserveTarget.trim()} cards` : '—'}</dd></div>
            {status && <div><dt>Curve</dt><dd>{status.initialMarketCap.toLocaleString()} to {status.migrationMarketCap.toLocaleString()} {QUOTE_SYMBOL}</dd></div>}
            {status && <div><dt>Supply</dt><dd>{status.supply.toLocaleString()}</dd></div>}
            {status?.sv151Usd != null && <div><dt>SV151</dt><dd>${status.sv151Usd.toFixed(4)}</dd></div>}
          </dl>
          <Button type="button" size="xl" block onClick={launch} disabled={busy || !publicKey || !configReady}>
            {busy ? 'Launching…' : 'Launch on DBC'}
          </Button>
          {error && <p className="alert danger" role="alert">{error}</p>}
        </div>

        {result && (
          <div className="panel pad-live" role="status">
            <h3>Pool live</h3>
            <dl className="facts">
              <div><dt>Signature</dt><dd><a href={solscanUrl('tx', result.signature)} target="_blank" rel="noreferrer">{shortKey(result.signature)}</a></dd></div>
              <div><dt>Pool</dt><dd><a href={solscanUrl('account', result.pool)} target="_blank" rel="noreferrer">{shortKey(result.pool)}</a></dd></div>
            </dl>
            <Button href={`/token/${result.mint}`} variant="secondary" block>Open coin</Button>
          </div>
        )}

        <dl className="facts pad-net">
          <div><dt>Network</dt><dd>{status?.cluster ?? '—'}</dd></div>
          <div><dt>Quote mint</dt><dd>{status ? <CopyAddress address={status.quoteMint} /> : '—'}</dd></div>
          {configReady && status?.config && <div><dt>Shared PoolConfig</dt><dd><CopyAddress address={status.config} /></dd></div>}
        </dl>
      </aside>
    </section>
  );
}
