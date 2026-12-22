'use client';

import { createPortal } from 'react-dom';
import { clientConfig } from '@/lib/clientConfig';
import './battle.css';

/** Deterministic pixel trainer sprite for a wallet (Showdown trainer art). */
const TRAINERS = ['red', 'blue', 'lance', 'cynthia', 'steven', 'dawn', 'hilbert', 'hilda', 'rosa', 'nate', 'brendan', 'may'];
export function trainerSprite(pubkey: string | null | undefined): string | null {
  if (!pubkey || !clientConfig.enablePokemonArt) return null;
  let h = 0;
  for (const c of pubkey) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return `${clientConfig.spriteHost}/trainers/${TRAINERS[h % TRAINERS.length]}.png`;
}

const short = (k: string) => `${k.slice(0, 4)}…${k.slice(-4)}`;
const label = (name: string | null, pubkey: string | null) => name?.toUpperCase() ?? (pubkey ? short(pubkey) : 'TRAINER');

function Side({ side, sprite, name }: { side: 'me' | 'foe'; sprite: string | null; name: string }) {
  return (
    <div className={`vsov-side ${side}`}>
      {sprite ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={sprite} alt="" />
      ) : <span className="vsov-unknown">?</span>}
      <b>{name}</b>
    </div>
  );
}

/**
 * The versus screen: `searching` faces you with an unknown trainer while matchmaking looks for one;
 * `locked` is the challenge, shown for a few seconds while the battle starts underneath.
 */
export function VsOverlay({ mode, meName, mePubkey, oppName, oppPubkey, stake, onCancel }: {
  mode: 'searching' | 'locked';
  meName: string | null;
  mePubkey: string | null;
  oppName: string | null;
  oppPubkey: string | null;
  stake: string;
  onCancel?: () => void;
}) {
  const searching = mode === 'searching';
  return createPortal(
    <div className={`vsov ${mode}`} role="dialog" aria-label={searching ? 'Searching for opponent' : 'Battle starting'}>
      <Side side="me" sprite={trainerSprite(mePubkey)} name={label(meName, mePubkey)} />
      <Side side="foe" sprite={searching ? null : trainerSprite(oppPubkey)} name={searching ? '???' : label(oppName, oppPubkey)} />
      {searching ? <span className="vsov-ball" /> : <span className="vsov-vs">VS</span>}
      <div className="vsov-say">
        <p>{searching ? 'Looking for a trainer with the same stake…' : `You are challenged by ${label(oppName, oppPubkey)}!`}<br />{stake}</p>
        {searching && onCancel && <button type="button" className="btn" onClick={onCancel}>Cancel search</button>}
      </div>
    </div>,
    document.body,
  );
}
