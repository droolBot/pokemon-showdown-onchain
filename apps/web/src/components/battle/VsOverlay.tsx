'use client';

import { Pokeball } from '@/components/Pokeball';
import { clientConfig } from '@/lib/clientConfig';

/** Deterministic pixel trainer sprite for a wallet (Showdown trainer art). */
const TRAINERS = ['red', 'blue', 'lance', 'cynthia', 'steven', 'dawn', 'hilbert', 'hilda', 'rosa', 'nate', 'brendan', 'may'];
export function trainerSprite(pubkey: string | null | undefined): string | null {
  if (!pubkey || !clientConfig.enablePokemonArt) return null;
  let h = 0;
  for (const c of pubkey) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return `${clientConfig.spriteHost}/trainers/${TRAINERS[h % TRAINERS.length]}.png`;
}

const short = (k: string) => `${k.slice(0, 4)}…${k.slice(-4)}`;

function TrainerCard({ name, pubkey, side, unknown }: {
  name: string | null;
  pubkey: string | null;
  side: 'left' | 'right';
  unknown?: boolean;
}) {
  const sprite = unknown ? null : trainerSprite(pubkey);
  const label = unknown ? '???' : name ? `@${name}` : pubkey ? short(pubkey) : 'Trainer';
  return (
    <div className={`vsov-card ${side} ${unknown ? 'unknown' : ''}`}>
      <div className="vsov-portrait">
        {sprite ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={sprite} alt={label} />
        ) : (
          <span className="vsov-silhouette">?</span>
        )}
      </div>
      <span className="vsov-name">{label}</span>
      <span className="vsov-sub">{unknown ? 'Searching the arena…' : 'Trainer'}</span>
    </div>
  );
}

/**
 * Full-screen VS experience: `searching` shows your trainer vs an unknown
 * silhouette with a spinning Poké Ball radar while matchmaking; `locked` is the
 * clash splash (both trainers slide in, red VS, stake on the line) shown for a
 * few seconds while the battle starts underneath.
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
  return (
    <div className={`vsov ${mode}`} role="dialog" aria-label={mode === 'searching' ? 'Searching for opponent' : 'Battle starting'}>
      <div className="vsov-split" aria-hidden />
      <div className="vsov-stage">
        <TrainerCard name={meName} pubkey={mePubkey} side="left" />
        <div className="vsov-center">
          {mode === 'searching' ? (
            <>
              <Pokeball size={72} spin className="vsov-ball" />
              <span className="vsov-vs-label">SEARCHING…</span>
            </>
          ) : (
            <span className="vsov-vs">VS</span>
          )}
          <span className="vsov-stake">{stake}</span>
        </div>
        <TrainerCard name={oppName} pubkey={oppPubkey} side="right" unknown={mode === 'searching'} />
      </div>
      <div className="vsov-footer">
        {mode === 'searching' ? (
          <>
            <span className="vsov-marquee">WAITING FOR A TRAINER WITH AN EQUAL STAKE — HANG TIGHT…</span>
            {onCancel && (
              <button type="button" className="btn secondary" onClick={onCancel}>
                Cancel search
              </button>
            )}
          </>
        ) : (
          <span className="vsov-marquee hot">TERMS LOCKED — BATTLE STARTING…</span>
        )}
      </div>
    </div>
  );
}
