'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useNetwork, useSession } from '@/components/Providers';
import { FaucetLink } from '@/components/FaucetLink';
import { apiClient, type Account } from '@/lib/api';
import { PageShell, PageHero, Panel, Button, EmptyState } from '@/components/ui';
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
        <EmptyState title="Sign in first" actions={<Button href="/login?next=/welcome" variant="accent">Sign in</Button>} />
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
      <PageHero title="Welcome, trainer" subtitle="Two things and you're in: a name other trainers can find you by, and where we send your receipts." />
      <Panel variant="game" pad="lg" className="stack" style={{ maxWidth: 560 }} aria-busy={!loaded}>
        <div className="field">
          <label htmlFor="w-uname">Username</label>
          <input id="w-uname" className="input" placeholder="e.g. ash_ketchum" value={username} maxLength={20}
            onChange={(e) => setUsername(e.target.value)} autoComplete="username" />
          <span className="muted" style={{ fontSize: 12 }}>3–20 characters, start with a letter, letters/numbers/_ only. Trainers challenge you by it.</span>
        </div>
        <div className="field">
          <label htmlFor="w-dname">Display name <span className="muted">(optional)</span></label>
          <input id="w-dname" className="input" placeholder="Ash" value={displayName} maxLength={32}
            onChange={(e) => setDisplayName(e.target.value)} autoComplete="nickname" />
        </div>
        <div className="field">
          <label>Email</label>
          {email ? (
            <>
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
              <span className="muted" style={{ fontSize: 12 }}>Verified when you signed in. Change these any time in Settings.</span>
            </>
          ) : (
            <span className="muted" style={{ fontSize: 13 }}>
              No email on this sign-in, so we won&apos;t send any. Sign in with email or Google to add one.
            </span>
          )}
        </div>
        {pubkey && (
          <p className="muted" style={{ fontSize: 13, margin: 0 }}>
            Your Solana wallet: <CopyAddress address={pubkey} className="addr-chip" />
            {network?.mode !== 'mainnet' && <><br /><FaucetLink address={pubkey} /></>}
          </p>
        )}
        {err && <div className="alert danger">{err}</div>}
        <Button variant="accent" onClick={() => void finish()} disabled={!loaded || saving || username.trim().length < 3}>
          {saving ? 'Saving…' : 'Finish sign-up'}
        </Button>
      </Panel>
    </PageShell>
  );
}
