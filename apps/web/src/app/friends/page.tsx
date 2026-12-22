'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useSession } from '@/components/Providers';
import { apiClient, type FriendItem } from '@/lib/api';
import { PageShell, PageHero, Panel, Button, SignInGate } from '@/components/ui';
import { UsernamePanel } from '@/components/social/UsernamePanel';
import { Icon } from '@/components/Icon';
import { trainerSprite } from '@/components/battle/VsOverlay';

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
      // accept either a wallet address or a @username
      const input = value.startsWith('@') ? { username: value.slice(1) } : { pubkey: value };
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
        <SignInGate title="Friends"
        host="celio" text="Sign in to add trainers by name and challenge them." />
      </PageShell>
    );
  }

  return (
    <PageShell>
      <PageHero
        title="Friends"
        host="celio"
        subtitle="Add trainers by username or wallet address, then challenge them from your list."
      />

      <div className="page-cols">
      <div className="stack">
      <UsernamePanel />

      <Panel variant="game" pad="lg" className="stack">
        <div>
          <h3 style={{ margin: '0 0 4px' }}>Add a friend</h3>
          <p className="muted fine" style={{ margin: 0, fontSize: 14 }}>
            Their @username, or their wallet address if they haven&apos;t picked a name.
          </p>
        </div>
        <div className="field">
          <label htmlFor="addfriend">Wallet address or @username</label>
          <div className="row" style={{ gap: 8 }}>
            <input
              id="addfriend"
              className="input"
              placeholder="Their Solana address (base58) or @username"
              value={addr}
              onChange={(e) => setAddr(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && void add()}
            />
            <Button variant="accent" onClick={() => void add()} disabled={busy || addr.trim().length < 2}>
              {busy ? 'Adding…' : 'Add friend'}
            </Button>
          </div>
          {err && <span className="muted" style={{ fontSize: 12, color: 'var(--danger)' }}>{err}</span>}
        </div>
      </Panel>
      </div>

      <Panel variant="game" pad="lg" className="stack">
        <div className="row between">
          <h3 style={{ margin: 0 }}>Your friends</h3>
          <span className="badge">{friends.length}</span>
        </div>
        {!loaded ? (
          <p className="muted"><span className="spinner" /> Loading…</p>
        ) : friends.length === 0 ? (
          <p className="muted" style={{ fontSize: 14 }}>No friends yet. Add a trainer by their username or wallet address.</p>
        ) : (
          <div className="stack" style={{ gap: 10 }}>
            {friends.map((f) => (
              <div className="friend-row" key={f.pubkey}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img className="friend-sprite" src={trainerSprite(f.pubkey) ?? ''} alt="" />
                <span className="friend-meta">
                  <span className="friend-name">{f.username ? `@${f.username}` : 'Unnamed trainer'}</span>
                  <span className="friend-addr">{short(f.pubkey)}, rating {f.rating}</span>
                </span>
                <Link href={`/battle?opp=${encodeURIComponent(f.pubkey)}${f.username ? `&name=${encodeURIComponent(f.username)}` : ''}`} className="btn accent sm">
                  <Icon name="sword" size={14} /> Battle
                </Link>
                <button type="button" className="btn ghost sm" onClick={() => void remove(f.pubkey)} aria-label="Remove friend">
                  <Icon name="trash" size={14} />
                </button>
              </div>
            ))}
          </div>
        )}
      </Panel>
      </div>
    </PageShell>
  );
}
