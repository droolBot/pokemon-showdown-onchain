'use client';

import { useEffect, useState } from 'react';
import { apiClient } from '@/lib/api';
import { Button } from '@/components/ui';

/** Claim or change the unique username linked to the wallet. On Settings and Friends. */
export function UsernamePanel() {
  const [username, setUsername] = useState<string | null>(null);
  const [input, setInput] = useState('');
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    apiClient
      .getProfile()
      .then((p) => { setUsername(p.username); setInput(p.username ?? ''); })
      .catch(() => {});
  }, []);

  const save = async () => {
    setSaving(true);
    setMsg(null);
    try {
      const r = await apiClient.setUsername(input.trim());
      setUsername(r.username);
      setMsg({ ok: true, text: `You're now @${r.username}.` });
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : 'Could not set username.' });
    } finally {
      setSaving(false);
    }
  };

  const v = input.trim();
  return (
    <section className="set">
      <header>
        <h2>{username ? 'Your trainer name' : 'Claim a trainer name'}</h2>
        <p>Other trainers find you and challenge you by it, so nobody has to paste a wallet address.</p>
      </header>
      <form className="field" onSubmit={(e) => { e.preventDefault(); void save(); }}>
        <label htmlFor="uname">Username</label>
        <div className="set-line">
          <input id="uname" className="input" placeholder="ash_ketchum" value={input} onChange={(e) => setInput(e.target.value)} maxLength={20} autoComplete="username" autoCapitalize="none" spellCheck={false} />
          <Button type="submit" variant={username ? 'secondary' : 'accent'} disabled={saving || v.length < 3 || v === username}>
            {saving ? 'Saving…' : username ? 'Change' : 'Claim'}
          </Button>
        </div>
        <span className={msg ? (msg.ok ? 'up fine' : 'down fine') : 'muted fine'} role="status">{msg?.text ?? '3 to 20 letters, numbers or _, starting with a letter.'}</span>
      </form>
    </section>
  );
}
