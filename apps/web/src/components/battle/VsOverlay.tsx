'use client';

import { useRef, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { useModal } from '@/components/ui/Overlay';
import { Room } from './Room';

const label = (name: string | null, pubkey: string | null) => name ?? (pubkey ? `${pubkey.slice(0, 4)}…${pubkey.slice(-4)}` : 'A trainer');

/**
 * Before the battle, all on one screen. `searching`: your light comes and goes while matchmaking looks for someone.
 * `staking`: someone is there and your wallet asks for the stake. `staked`: yours is in escrow and your light stays on.
 * `locked`: both lights are on, shown for a few seconds while the battle loads under it.
 */
export function VsOverlay({ mode, say, meName, mePubkey, oppName, oppPubkey, stake, pot, onClose }: {
  mode: 'searching' | 'staking' | 'staked' | 'locked';
  /** the latest word on the stakes */
  say: string;
  meName: string | null; mePubkey: string | null;
  oppName: string | null; oppPubkey: string | null;
  /** what each side puts in, and what that makes together */
  stake: string | null; pot: string | null;
  /** ends the search, or puts this away while the stakes carry on */
  onClose?: () => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  useModal(box, () => onClose?.());
  const searching = mode === 'searching', locked = mode === 'locked';
  const mine = label(meName, mePubkey), theirs = label(oppName, oppPubkey);
  const [title, line] = searching ? ['Looking for an opponent', 'They have to stake the same as you.']
    : locked ? [pot ?? 'Friendly battle', pot ? 'in escrow for the winner' : 'Nothing is staked.']
    : [say, 'Everything has to be in escrow within 2 minutes, or it goes back.'];

  return createPortal(
    <div ref={box} tabIndex={-1} className={`vs is-${mode}`} role="dialog" aria-modal="true" aria-label={searching ? 'Looking for an opponent' : locked ? 'The battle is starting' : 'Putting in the stakes'}>
      {/* --w: the letters of the longer name, so that both fit on their side in one size */}
      <div className="vs-stage" data-lit={locked ? undefined : 'a'} style={{ '--w': Math.max(mine.length, searching ? 0 : theirs.length) } as CSSProperties}>
        <Room />
        <div className={`vs-side is-a${mode === 'staking' ? ' is-out' : ''}`}><b>{mine}</b>{stake && <span>{stake}</span>}</div>
        {!searching && <div className={`vs-side is-b${locked ? '' : ' is-out'}`}><b key={theirs}>{theirs}</b>{stake && <span>{stake}</span>}</div>}
        <div className="vs-say" role="status">
          <b>{title}</b>
          <span className="muted">{line}</span>
          {onClose && (
            <div className="actions">
              {/* the server asks for a stake that isn't in again on every page load */}
              {mode === 'staking' && /^(You declined|Stake (failed|not))/.test(say) && <button type="button" className="btn accent" onClick={() => location.reload()}>Reload the page</button>}
              <button type="button" className="btn" onClick={onClose}>{searching ? 'Cancel' : 'Close'}</button>
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}
