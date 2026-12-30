'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useSession } from '@/components/Providers';
import { apiClient, type FriendItem } from '@/lib/api';
import { X } from 'lucide-react';
import { PageShell, PageHero, Button, SignInGate } from '@/components/ui';
import { UsernamePanel } from '@/components/social/UsernamePanel';
import '@/components/account.css';

const short = (k: string) => `${k.slice(0, 4)}…${k.slice(-4)}`;

export default function FriendsPage() {
  const { signedIn } = useSession();
  const [friends, setFriends] = useState<FriendItem[]>([]);
  const [addr, setAddr] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);

  const load = useCallback(() => {
    apiClient.listFriends().then((r) => { setFriends(r.friends); setLoaded(true); }).catch(() => setLoaded(true));
  }, []);

  useEffect(() => { if (signedIn) load(); }, [signedIn, load]);

  const add = async () => {
    const value = addr.trim();
    if (!value) return;
    setBusy(true);
    setErr(null);
    try {
      // a username is at most 20 characters, a wallet address at least 32
      const input = value.length > 24 ? { pubkey: value } : { username: value.replace(/^@/, '') };
      await apiClient.addFriend(input);
      setAddr('');
      load();
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Could not add friend.');
    } finally {
      setBusy(false);
    }
  };

  const remove = async (pubkey: string) => {
    await apiClient.removeFriend(pubkey).catch(() => {});
    setFriends((f) => f.filter((x) => x.pubkey !== pubkey));
  };

  if (!signedIn) {
    return (
      <PageShell>
        <SignInGate title="Friends" text="Sign in to add trainers by name and challenge them." />
      </PageShell>
    );
  }

  return (
    <PageShell>
      <PageHero title="Friends" subtitle="The trainers you battle often. Challenge one and they get your terms right away." />

      <div className="fr">
        <section aria-busy={!loaded}>
          <form className="fr-add" onSubmit={(e) => { e.preventDefault(); void add(); }}>
            <input className="input" placeholder="Username or wallet address" value={addr} onChange={(e) => setAddr(e.target.value)} aria-label="Add a friend by username or wallet address" autoCapitalize="none" autoComplete="off" spellCheck={false} />
            <Button type="submit" disabled={busy || addr.trim().length < 2}>{busy ? 'Adding…' : 'Add friend'}</Button>
          </form>
          {err && <p className="down fine" role="alert">{err}</p>}

          {!loaded ? (
            <ul className="fr-list" aria-hidden>{[0, 1, 2].map((i) => <li key={i}><span className="skeleton fr-wait" /></li>)}</ul>
          ) : friends.length === 0 ? (
            <p className="fr-none">No friends yet. Ask a trainer for their username, then add them here.</p>
          ) : (
            <ul className="fr-list">
              {friends.map((f) => {
                const name = f.username ?? short(f.pubkey);
                return (
                  <li key={f.pubkey}>
                    <span className="avatar" aria-hidden>{(f.username ?? '?')[0]!.toUpperCase()}</span>
                    <span className="fr-who"><b>{name}</b><span>{f.username ? short(f.pubkey) : 'No username yet'}</span></span>
                    <span className="fr-elo"><b>{f.rating}</b><span>rating</span></span>
                    <Link href={`/battle?opp=${encodeURIComponent(f.pubkey)}${f.username ? `&name=${encodeURIComponent(f.username)}` : ''}`} className="btn">Challenge</Link>
                    <button type="button" className="fr-x" onClick={() => void remove(f.pubkey)} aria-label={`Remove ${name}`} title="Remove"><X size={18} aria-hidden /></button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
        <aside><UsernamePanel /></aside>
      </div>
    </PageShell>
  );
}
