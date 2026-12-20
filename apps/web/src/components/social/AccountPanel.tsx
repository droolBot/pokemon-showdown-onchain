'use client';

import { useEffect, useState } from 'react';
import { apiClient, type Account } from '@/lib/api';
import { Panel, Button } from '@/components/ui';
import { CopyAddress } from '@/components/CopyAddress';

const day = (iso: string) => new Date(iso).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });

/** The account behind the wallet: email, display name and which emails we send. */
export function AccountPanel() {
  const [account, setAccount] = useState<Account | null>(null);
  const [pubkey, setPubkey] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    apiClient
      .getProfile()
      .then((p) => { setPubkey(p.pubkey); setAccount(p.account); setName(p.account?.displayName ?? ''); })
      .catch(() => {})
      .finally(() => setLoaded(true));
  }, []);

  const save = async (patch: { displayName?: string | null; emailBattles?: boolean; emailPayouts?: boolean }) => {
    setSaving(true);
    setMsg(null);
    try {
      const r = await apiClient.updateAccount(patch);
      setAccount(r.account);
      setMsg({ ok: true, text: 'Saved.' });
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : 'Could not save.' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Panel variant="game" pad="lg" className="stack">
      <div>
        <h3 style={{ margin: '0 0 4px' }}>Account</h3>
        <p className="muted" style={{ margin: 0, fontSize: 14 }}>
          {!loaded ? 'Loading…' : account?.privyUserId ? 'Signed in with email, Google or a wallet through Privy.' : 'Signed in with your wallet.'}
          {account && <> Member since {day(account.createdAt)}, last signed in {day(account.lastLoginAt)}.</>}
        </p>
      </div>
      <div className="field">
        <label>Wallet</label>
        {pubkey && <CopyAddress address={pubkey} className="addr-chip" />}
      </div>
      <div className="field">
        <label htmlFor="acct-name">Display name</label>
        <div className="row" style={{ gap: 8 }}>
          <input id="acct-name" className="input" placeholder="Ash" value={name} maxLength={32}
            onChange={(e) => setName(e.target.value)} style={{ maxWidth: 280 }} />
          <Button variant="secondary" disabled={saving || name.trim() === (account?.displayName ?? '')}
            onClick={() => void save({ displayName: name.trim() || null })}>
            Save
          </Button>
        </div>
      </div>
      <div className="field">
        <label>Email</label>
        {!loaded ? null : account?.email ? (
          <>
            <span><strong>{account.email}</strong> <span className="muted" style={{ fontSize: 12 }}>(verified)</span></span>
            <label className="pref-row">
              <span>Battle results</span>
              <input type="checkbox" checked={account.emailBattles} disabled={saving}
                onChange={(e) => void save({ emailBattles: e.target.checked })} />
            </label>
            <label className="pref-row">
              <span>Payout receipts</span>
              <input type="checkbox" checked={account.emailPayouts} disabled={saving}
                onChange={(e) => void save({ emailPayouts: e.target.checked })} />
            </label>
          </>
        ) : (
          <span className="muted" style={{ fontSize: 13 }}>None. Sign in with email or Google to get battle results and payout receipts by email.</span>
        )}
      </div>
      {msg && <div className={`alert ${msg.ok ? 'good' : 'danger'}`}>{msg.text}</div>}
    </Panel>
  );
}
