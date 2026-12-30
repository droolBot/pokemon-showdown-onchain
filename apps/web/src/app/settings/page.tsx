'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useSession } from '@/components/Providers';
import { useAppData } from '@/components/AppDataProvider';
import { apiClient, type DasNetwork } from '@/lib/api';
import { PageShell, PageHero, Button, SignInGate } from '@/components/ui';
import { UsernamePanel } from '@/components/social/UsernamePanel';
import { AccountPanel } from '@/components/social/AccountPanel';
import { CopyAddress } from '@/components/CopyAddress';
import { getPrefs, setPref, DEFAULT_PREFS, type Prefs } from '@/lib/prefs';
import { dispatchNetworkChange } from '@/lib/networkEvents';
import '@/components/account.css';

const NETWORKS: { id: DasNetwork; label: string; blurb: string }[] = [
  { id: 'devnet', label: 'Devnet', blurb: 'Play with free test SOL. Buy cards on the market or add them by hand.' },
  { id: 'mainnet', label: 'Mainnet', blurb: 'Your real Phygitals cards on Solana mainnet. Buy new ones on Magic Eden or Phygitals.' },
];

export default function SettingsPage() {
  const { signedIn } = useSession();
  const { settings, refreshSettings } = useAppData();
  const [mode, setMode] = useState<DasNetwork>(() => settings?.mode ?? 'devnet');
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [testing, setTesting] = useState(false);
  const [probe, setProbe] = useState<{ ok: boolean; latencyMs: number; sampleAssets?: number; error?: string } | null>(null);
  const [prefs, setPrefs] = useState<Prefs>(DEFAULT_PREFS);

  useEffect(() => setPrefs(getPrefs()), []);
  const togglePref = <K extends keyof Prefs>(key: K, value: Prefs[K]) => setPrefs(setPref(key, value));

  useEffect(() => {
    if (settings) setMode(settings.mode);
  }, [settings?.mode]);

  useEffect(() => {
    if (signedIn) void refreshSettings();
  }, [signedIn, refreshSettings]);

  const applyNetwork = async (next: DasNetwork) => {
    if (saving || next === settings?.mode || !settings?.canEditMode) return;
    const rpcOk =
      next === 'mainnet' ? settings?.rpcConfigured.mainnet : settings?.rpcConfigured.devnet;
    if (!rpcOk) {
      setErr(`Server missing Helius config for ${next}.`);
      return;
    }

    setMode(next);
    dispatchNetworkChange(next);
    setSaving(true);
    setStatus(null);
    setErr(null);
    try {
      const s = await apiClient.setSettings({ mode: next });
      setMode(s.mode);
      void refreshSettings();
      setStatus(`Switched to ${s.mode}. Wallet and collection now use ${s.cluster}.`);
      dispatchNetworkChange(s.mode);
      try {
        sessionStorage.removeItem('battler_assets_v1');
      } catch {
        /* quota */
      }
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Switch failed');
      if (settings) {
        setMode(settings.mode);
        dispatchNetworkChange(settings.mode);
      }
    } finally {
      setSaving(false);
    }
  };

  const testConnection = async () => {
    setTesting(true);
    setProbe(null);
    setErr(null);
    try {
      const r = await apiClient.testSettings({ mode: shownMode });
      setProbe(r);
    } catch (e) {
      setProbe({ ok: false, latencyMs: 0, error: e instanceof Error ? e.message : 'Probe failed' });
    } finally {
      setTesting(false);
    }
  };

  if (!signedIn) {
    return (
      <PageShell>
        <SignInGate title="Settings" text="Sign in to change your trainer name and preferences." />
      </PageShell>
    );
  }

  if (!settings) {
    return (
      <PageShell>
        <PageHero title="Settings" subtitle="Loading…" />
        <div className="skeleton set-wait" aria-hidden />
      </PageShell>
    );
  }

  const shownMode = saving ? mode : (settings?.mode ?? mode);
  const activeRpcOk = shownMode === 'mainnet' ? settings.rpcConfigured.mainnet : settings.rpcConfigured.devnet;

  return (
    <PageShell>
      <PageHero title="Settings" />

      <AccountPanel />
      <UsernamePanel />

      <section className="set">
        <header>
          <h2>On this device</h2>
          <p>These stay in this browser and are not part of your account.</p>
        </header>
        <div>
          <label className="pref-row">
            <span>Sound effects</span>
            <input type="checkbox" checked={!prefs.muteSound} onChange={(e) => togglePref('muteSound', !e.target.checked)} />
          </label>
          <label className="pref-row">
            <span>Pokémon cries</span>
            <input type="checkbox" checked={prefs.cardCries} onChange={(e) => togglePref('cardCries', e.target.checked)} />
          </label>
          <label className="pref-row">
            <span>Attack animations</span>
            <input type="checkbox" checked={!prefs.reduceMotion} onChange={(e) => togglePref('reduceMotion', !e.target.checked)} />
          </label>
          <label className="pref-row">
            <span>Battle text speed</span>
            <select className="select" value={prefs.battleSpeed} onChange={(e) => togglePref('battleSpeed', e.target.value as Prefs['battleSpeed'])}>
              <option value="slow">Slow</option>
              <option value="normal">Normal</option>
              <option value="fast">Fast</option>
            </select>
          </label>
        </div>
      </section>

      <section className="set">
        <header>
          <h2>Network</h2>
          <p>{settings.canEditMode ? 'Switching takes effect right away, for everyone on this server.' : `The app runs on Solana ${settings.mode} for everyone.`}</p>
        </header>
        <div className="set-body">
          <div className="set-nets" role="radiogroup" aria-label="Network">
            {NETWORKS.map((n) => (
              <label key={n.id} className={shownMode === n.id ? 'is-on' : ''}>
                <input type="radio" name="network" checked={shownMode === n.id} disabled={saving || !settings.canEditMode} onChange={() => void applyNetwork(n.id)} />
                <span><b>{n.label}</b><span>{n.blurb}</span></span>
              </label>
            ))}
          </div>

          {settings.canEditMode && !activeRpcOk && (
            <p className="alert warn">
              The server has no Helius key for <strong>{shownMode}</strong>. Set <code>HELIUS_API_KEY</code> where the app is hosted.
            </p>
          )}
          {shownMode === 'mainnet' && (
            <p className="alert warn">
              Mainnet shows cards you already own. To buy new cards, visit{' '}
              <a href="https://magiceden.io/marketplace/phygitals" target="_blank" rel="noopener noreferrer">Magic Eden</a>
              {' '}or{' '}
              <a href="https://phygitals.com/marketplace" target="_blank" rel="noopener noreferrer">Phygitals</a>.
            </p>
          )}

          {settings.canEditMode && (
            <>
              <div className="set-line is-wrap">
                <Button variant="secondary" onClick={() => void testConnection()} disabled={testing || !activeRpcOk}>{testing ? 'Testing…' : 'Test the connection'}</Button>
                {probe && (
                  <span className={probe.ok ? 'up' : 'down'} role="status">
                    {probe.ok ? <>Reachable in {probe.latencyMs} ms{typeof probe.sampleAssets === 'number' ? `, ${probe.sampleAssets} ${probe.sampleAssets === 1 ? 'asset' : 'assets'} found` : ''}</> : (probe.error ?? 'Unreachable')}
                  </span>
                )}
              </div>
              <p className="muted fine">
                The RPC key stays on the server. Mainnet: {settings.rpcConfigured.mainnet ? 'configured' : 'missing'}. Devnet: {settings.rpcConfigured.devnet ? 'configured' : 'missing'}. Cluster: {settings.cluster}.
              </p>
              <div className="field">
                <span className="set-name">Supported collections</span>
                {settings.supportedCollections.length ? (
                  <div className="row">{settings.supportedCollections.map((c) => <CopyAddress key={c} address={c} className="addr-chip" />)}</div>
                ) : (
                  <span className="muted fine">Set <code>PHYGITALS_COLLECTION_MINTS</code> on the server to lock the allow-list.</span>
                )}
              </div>
            </>
          )}

          {saving && <p className="muted" role="status">Switching network…</p>}
          {status && <p className="alert good" role="status">{status} <Link href="/collection">Open your collection</Link></p>}
          {err && <p className="alert danger" role="alert">{err}</p>}
        </div>
      </section>
    </PageShell>
  );
}
