'use client';

import { createPortal } from 'react-dom';
import { Room } from './Room';

// \u2060 keeps a line from breaking at the dots
const label = (name: string | null, pubkey: string | null) => name ?? (pubkey ? `${pubkey.slice(0, 4)}\u2060…\u2060${pubkey.slice(-4)}` : 'Trainer');

/**
 * Before the battle. `searching`: your light is on and the other platform is empty while matchmaking
 * looks for someone. `locked`: both lights are on, shown for a few seconds while the battle loads under it.
 */
export function VsOverlay({ mode, meName, mePubkey, oppName, oppPubkey, stake, pot, onCancel }: {
  mode: 'searching' | 'locked';
  meName: string | null; mePubkey: string | null;
  oppName: string | null; oppPubkey: string | null;
  /** what each side puts in, and what that makes together */
  stake: string | null; pot: string | null;
  onCancel?: () => void;
}) {
  const searching = mode === 'searching';
  return createPortal(
    <div className={`vs is-${mode}`} role="dialog" aria-modal="true" aria-label={searching ? 'Looking for an opponent' : 'The battle is starting'}>
      <div className="vs-stage" data-lit={searching ? 'a' : undefined}>
        <Room />
        <div className="vs-side is-a"><b>{label(meName, mePubkey)}</b>{stake && <span>{stake}</span>}</div>
        {!searching && <div className="vs-side is-b"><b>{label(oppName, oppPubkey)}</b>{stake && <span>{stake}</span>}</div>}
        <div className="vs-say" role="status">
          <b>{searching ? 'Looking for an opponent' : pot ?? 'Friendly battle'}</b>
          <span className="muted">{searching ? 'They have to stake the same as you.' : pot ? 'in escrow for the winner' : 'Nothing is staked.'}</span>
          {searching && onCancel && <button type="button" className="btn" onClick={onCancel}>Cancel</button>}
        </div>
      </div>
    </div>,
    document.body,
  );
}
