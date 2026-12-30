'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useNetwork, useSession } from '@/components/Providers';
import { FaucetLink } from '@/components/FaucetLink';
import { apiClient, type Account } from '@/lib/api';
import { PageShell, Button, SignInGate } from '@/components/ui';
import '@/components/account.css';
import { CopyAddress } from '@/components/CopyAddress';

/** Sign-up, after the first Privy sign-in: pick a username, confirm the email, then the dashboard. */
export default function WelcomePage() {
  const { signedIn, pubkey } = useSession();
  const network = useNetwork();
  const router = useRouter();
  const [account, setAccount] = useState<Account | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [emailBattles, setEmailBattles] = useState(true);
  const [emailPayouts, setEmailPayouts] = useState(true);
  const [confirmEmail, setConfirmEmail] = useState(true);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    if (!signedIn) return;
    apiClient
      .getProfile()
      .then((p) => {
        if (p.account?.onboardedAt) return router.replace('/dashboard');
        setAccount(p.account);
        setUsername(p.username ?? '');
        setDisplayName(p.account?.displayName ?? '');
      })
      .catch((e: unknown) => setErr(e instanceof Error ? e.message : 'Could not load your account.'))
      .finally(() => setLoaded(true));
  }, [signedIn, router]);

  if (!signedIn) {
    return (
      <PageShell>
        <SignInGate title="Pick your trainer name" text="Sign in first, then pick it here." />
      </PageShell>
    );
  }

  const email = account?.email ?? null;
  const finish = async () => {
    setSaving(true);
    setErr(null);
    try {
      await apiClient.updateAccount({
        username: username.trim(),
        displayName: displayName.trim() || null,
        // no confirmed email: send nothing
        emailBattles: !!email && confirmEmail && emailBattles,
        emailPayouts: !!email && confirmEmail && emailPayouts,
        onboard: true,
      });
      router.replace('/dashboard');
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Could not save.');
      setSaving(false);
    }
  };

  return (
    <PageShell>
      <form className="welcome-col" aria-busy={!loaded} onSubmit={(e) => { e.preventDefault(); void finish(); }}>
        <header>
          <span className="avatar" aria-hidden>{username.trim()[0]?.toUpperCase() ?? ''}</span>
          <h1>Pick your trainer name</h1>
          <p className="muted">It’s how other trainers find you and challenge you.</p>
        </header>
        <div className="field">
          <label htmlFor="w-uname">Username</label>
          <input id="w-uname" className="input" placeholder="ash_ketchum" value={username} maxLength={20}
            onChange={(e) => setUsername(e.target.value)} autoComplete="username" autoCapitalize="none" spellCheck={false} />
          <span className="muted fine">3 to 20 letters, numbers or _, starting with a letter.</span>
        </div>
        <div className="field">
          <label htmlFor="w-dname">Display name <span className="muted">(optional)</span></label>
          <input id="w-dname" className="input" placeholder="Ash" value={displayName} maxLength={32}
            onChange={(e) => setDisplayName(e.target.value)} autoComplete="nickname" />
        </div>
        <div className="field">
          <span className="set-name">Email</span>
          {email ? (
            <>
              <div>
                <label className="pref-row">
                  <span>Send my emails to <strong>{email}</strong></span>
                  <input type="checkbox" checked={confirmEmail} onChange={(e) => setConfirmEmail(e.target.checked)} />
                </label>
                {confirmEmail && (
                  <>
                    <label className="pref-row">
                      <span>Battle results</span>
                      <input type="checkbox" checked={emailBattles} onChange={(e) => setEmailBattles(e.target.checked)} />
                    </label>
                    <label className="pref-row">
                      <span>Payout receipts</span>
                      <input type="checkbox" checked={emailPayouts} onChange={(e) => setEmailPayouts(e.target.checked)} />
                    </label>
                  </>
                )}
              </div>
              <span className="muted fine">Verified when you signed in. Change these any time in Settings.</span>
            </>
          ) : (
            <span className="muted fine">No email on this sign-in, so we won’t send any. Sign in with email or Google to add one.</span>
          )}
        </div>
        {pubkey && (
          <div className="field">
            <span className="set-name">Your Solana wallet</span>
            <CopyAddress address={pubkey} className="addr-chip" />
            {network?.mode !== 'mainnet' && <p className="muted fine"><FaucetLink address={pubkey} /></p>}
          </div>
        )}
        {err && <p className="alert danger" role="alert">{err}</p>}
        <Button type="submit" size="xl" disabled={!loaded || saving || username.trim().length < 3}>
          {saving ? 'Saving…' : 'Finish sign-up'}
        </Button>
      </form>
    </PageShell>
  );
}
