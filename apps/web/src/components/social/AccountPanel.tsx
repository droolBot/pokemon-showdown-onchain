'use client';

import { useEffect, useState } from 'react';
import { apiClient, type Account } from '@/lib/api';
import { Button } from '@/components/ui';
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
    <section className="set">
      <header>
        <h2>Account</h2>
        <p>
          {!loaded ? 'Loading…' : account?.privyUserId ? 'You sign in with email, Google or a wallet.' : 'You sign in with your wallet.'}
          {account && <> Member since {day(account.createdAt)}.</>}
        </p>
      </header>
      <div className="set-body">
        <div className="field">
          <span className="set-name">Wallet</span>
          {pubkey ? <CopyAddress address={pubkey} className="addr-chip" /> : <span className="muted">…</span>}
        </div>
        <form className="field" onSubmit={(e) => { e.preventDefault(); void save({ displayName: name.trim() || null }); }}>
          <label htmlFor="acct-name">Display name</label>
          <div className="set-line">
            <input id="acct-name" className="input" placeholder="Ash" value={name} maxLength={32} onChange={(e) => setName(e.target.value)} autoComplete="nickname" />
            <Button type="submit" variant="secondary" disabled={saving || name.trim() === (account?.displayName ?? '')}>Save</Button>
          </div>
          {msg && <span className={msg.ok ? 'up fine' : 'down fine'} role="status">{msg.text}</span>}
        </form>
        <div className="field">
          <span className="set-name">Email</span>
          {!loaded ? null : account?.email ? (
            <>
              <span>{account.email} <span className="muted">(verified)</span></span>
              <div>
                <label className="pref-row">
                  <span>Email me battle results</span>
                  <input type="checkbox" checked={account.emailBattles} disabled={saving} onChange={(e) => void save({ emailBattles: e.target.checked })} />
                </label>
                <label className="pref-row">
                  <span>Email me payout receipts</span>
                  <input type="checkbox" checked={account.emailPayouts} disabled={saving} onChange={(e) => void save({ emailPayouts: e.target.checked })} />
                </label>
              </div>
            </>
          ) : (
            <span className="muted fine">None. Sign in with email or Google to get battle results and payout receipts by email.</span>
          )}
        </div>
      </div>
    </section>
  );
}
