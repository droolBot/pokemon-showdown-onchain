'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useConnection } from '@solana/wallet-adapter-react';
import { LAMPORTS_PER_SOL, PublicKey } from '@solana/web3.js';
import type { WagerTerms } from '@battler/core';
import type { CollectionCard } from '@battler/das';
import type { AssetsResponse, PublicUser } from '@/lib/api';
import { Icon } from '@/components/Icon';
import { PageHero } from '@/components/ui';
import { OpponentPicker } from '@/components/social/OpponentPicker';
import { trainerSprite } from '@/components/battle/VsOverlay';
import { iconSprite } from '@/lib/battle';
import { WagerChip, formatCryptoWager } from './shared';
import { WagerBanner } from './WagerBanner';
import { CopyAddress } from '@/components/CopyAddress';

export interface NegoView {
  status: string;
  wager: WagerTerms;
  challengerAccepted: boolean;
  challengeeAccepted: boolean;
}

const shortKey = (k: string) => `${k.slice(0, 4)}…${k.slice(-4)}`;

/** Face-off strip: you vs the opposing trainer — shown while challenging + negotiating. */
function VsPanel({ me, opp, oppFallbackKey, oppFallbackName }: {
  me: PublicUser | null;
  opp: PublicUser | null;
  oppFallbackKey: string;
  oppFallbackName: string | null;
}) {
  const oppName = opp?.username ?? oppFallbackName;
  const oppLabel = oppName ? `@${oppName}` : oppFallbackKey ? shortKey(oppFallbackKey) : 'Opponent';
  const meLabel = me?.username ? `@${me.username}` : me ? shortKey(me.pubkey) : 'You';
  const meSprite = trainerSprite(me?.pubkey);
  const oppSprite = trainerSprite(opp?.pubkey ?? oppFallbackKey);
  return (
    <div className="vs-panel">
      <div className="vs-side">
        {meSprite ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img className="vs-av-sprite" src={meSprite} alt="" />
        ) : (
          <span className="vs-av">{(me?.username ?? 'Y').slice(0, 1).toUpperCase()}</span>
        )}
        <span>
          <span className="vs-name">{meLabel}</span>
          <span className="vs-sub">You{me ? `, rating ${me.rating}` : ''}</span>
        </span>
      </div>
      <span className="vs-x">VS</span>
      <div className="vs-side foe">
        {oppSprite ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img className="vs-av-sprite" src={oppSprite} alt="" />
        ) : (
          <span className="vs-av">{(oppName ?? '?').slice(0, 1).toUpperCase()}</span>
        )}
        <span>
          <span className="vs-name">{oppLabel}</span>
          <span className="vs-sub">Challenger{opp ? `, rating ${opp.rating}` : ''}</span>
        </span>
      </div>
    </div>
  );
}

export function BattleLobby({
  pubkey,
  status,
  searching,
  onCancelSearch,
  oppKey,
  onOppKey,
  oppName,
  onOppName,
  wmode,
  onWmode,
  onFindWagerMatch,
  wkind,
  onWkind,
  wamount,
  onWamount,
  wcard,
  onWcard,
  playableCards,
  wagerReady,
  busy,
  onSendChallenge,
  nego,
  myAccepted,
  oppAccepted,
  incomingChallenge,
  onAccept,
  onCounter,
  onReject,
  assets,
  me,
  oppUser,
  wonderCard,
  onWonderCard,
  onWonderJoin,
  onWonderLeave,
  wonderBusy,
  wonderState,
}: {
  pubkey: string | null;
  status: string;
  searching: boolean;
  onCancelSearch: () => void;
  oppKey: string;
  onOppKey: (v: string) => void;
  oppName: string | null;
  onOppName: (v: string | null) => void;
  wmode: 'random' | 'specific' | 'wonder';
  onWmode: (m: 'random' | 'specific' | 'wonder') => void;
  onFindWagerMatch: () => void;
  wkind: 'crypto' | 'card';
  onWkind: (k: 'crypto' | 'card') => void;
  wamount: number;
  onWamount: (n: number) => void;
  wcard: string | null;
  onWcard: (id: string) => void;
  playableCards: CollectionCard[];
  wagerReady: boolean;
  busy: boolean;
  onSendChallenge: () => void;
  nego: NegoView | null;
  myAccepted: boolean;
  oppAccepted: boolean;
  incomingChallenge: boolean;
  onAccept: () => void;
  onCounter: () => void;
  onReject: () => void;
  assets: AssetsResponse | null;
  me: PublicUser | null;
  oppUser: PublicUser | null;
  wonderCard: string | null;
  onWonderCard: (id: string) => void;
  onWonderJoin: () => void;
  onWonderLeave: () => void;
  wonderBusy: boolean;
  wonderState: { status: 'queued' | 'matched' | 'refunded' | 'error'; message?: string; receivedAssetId?: string } | null;
}) {
  // the signed-in wallet's SOL, read from the cluster (the session wallet, so it works for any sign-in)
  const { connection } = useConnection();
  const [sol, setSol] = useState<number | null>(null);
  useEffect(() => {
    if (!pubkey) return;
    let alive = true;
    const load = () => { connection.getBalance(new PublicKey(pubkey), 'confirmed').then((l) => alive && setSol(l / LAMPORTS_PER_SOL)).catch(() => {}); };
    load();
    window.addEventListener('balance-refresh', load);
    return () => { alive = false; window.removeEventListener('balance-refresh', load); };
  }, [connection, pubkey]);

  return (
    <div className="stack">
      <PageHero
        title="Arena"
        host="leaguestaff"
        subtitle="Stake SOL or a card. Play a random trainer, or challenge one you pick."
        actions={
          <span className="badge">
            {searching ? (
              <>
                <span className="spinner" style={{ marginRight: 6 }} />
                {status}
              </>
            ) : (
              status
            )}
          </span>
        }
      />

      <div className="lobby">
        <div className="game-panel pad-lg wallet-card stack">
          <div className="row between">
            <h3 style={{ margin: 0 }}>
              <Icon name="wallet" size={18} className="muted-ico" /> Your wallet
            </h3>
            {pubkey && <CopyAddress address={pubkey} className="muted" />}
          </div>
          <div className="bigcredits">
            {sol === null ? '…' : sol.toLocaleString(undefined, { maximumFractionDigits: 3 })}
            <span className="muted" style={{ fontSize: 16 }}>SOL</span>
          </div>
          <span className="muted fine" style={{ fontSize: 12, marginTop: -6 }}>
            On-chain SOL escrow. Both stakes are held until the winner is paid (2.5% fee).
          </span>
          <div className="row">
            <Link href="/team" className="btn secondary">Edit team</Link>
          </div>
        </div>

        <div className="game-panel pad-lg stack">
          {incomingChallenge && nego && (
            <div className="callout accent" style={{ marginBottom: 4 }}>
              <strong>Incoming challenge.</strong>{' '}
              Stake on the line:{' '}
              <WagerChip w={nego.wager} assets={assets} onChain currency="SOL" />
              . Review the terms below.
            </div>
          )}

          <div className="segmented" role="tablist" aria-label="Wager mode">
            <button type="button" className={wmode === 'random' ? 'on' : ''} onClick={() => { onWmode('random'); if (wkind === 'card') onWkind('crypto'); }}>
              Random match
            </button>
            <button type="button" className={wmode === 'specific' ? 'on' : ''} onClick={() => onWmode('specific')}>
              Challenge a trainer
            </button>
            <button type="button" className={wmode === 'wonder' ? 'on' : ''} onClick={() => onWmode('wonder')}>
              Wonder Trade
            </button>
          </div>

          {wmode === 'random' && (
            <p className="muted fine" style={{ margin: 0, fontSize: 14 }}>
              Set your SOL stake. We&apos;ll pair you with a random trainer staking the same amount.
            </p>
          )}
          {wmode === 'specific' && (
            <>
              <p className="muted fine" style={{ margin: 0, fontSize: 14 }}>
                Challenge a specific trainer and negotiate stakes. Both must accept before the battle locks.
              </p>
              <OpponentPicker
                selectedPubkey={oppKey}
                selectedName={oppName}
                onSelect={(pk, name) => { onOppKey(pk); onOppName(name); }}
                onClear={() => { onOppKey(''); onOppName(null); }}
              />
            </>
          )}
          {wmode === 'wonder' && (
            <div className="stack" style={{ gap: 12 }}>
              <p className="muted" style={{ margin: 0, fontSize: 14 }}>
                Send one of your cards into the void. It goes to escrow, and you get a{' '}
                <strong>random card from another trainer</strong> the moment one is queued. No take-backs after the swap.
              </p>
              {wonderState?.status === 'queued' ? (
                <>
                  <div className="callout">
                    <span className="spinner" style={{ marginRight: 8 }} />
                    Your card is in escrow, waiting for another trainer to join the Wonder Trade…
                  </div>
                  <button type="button" className="btn secondary" onClick={onWonderLeave}>
                    Leave queue (card is returned)
                  </button>
                </>
              ) : wonderState?.status === 'matched' ? (
                <div className="callout accent">
                  <strong>Wonder Trade complete.</strong> You received a new card.{' '}
                  <Link href="/collection">See it in your collection</Link>.
                </div>
              ) : (
                <>
                  <div className="field">
                    <label>Pick the card to trade away</label>
                    {playableCards.length === 0 ? (
                      <span className="muted" style={{ fontSize: 13 }}>
                        No cards yet. <Link href="/add-card">Add one</Link>.
                      </span>
                    ) : (
                      <div className="mini-cards">
                        {playableCards.map((c) => (
                          <button
                            key={c.assetId}
                            type="button"
                            className={`mini-card ${wonderCard === c.assetId ? 'on' : ''}`}
                            onClick={() => onWonderCard(c.assetId)}
                            title={c.cardName}
                          >
                            {iconSprite(c.speciesId!) && (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img src={iconSprite(c.speciesId!)} alt={c.speciesId!} style={{ imageRendering: 'pixelated' }} />
                            )}
                            <span>{c.speciesId}</span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                  <button
                    type="button"
                    className="btn accent block"
                    onClick={onWonderJoin}
                    disabled={!wonderCard || wonderBusy}
                  >
                    {wonderBusy ? 'Depositing…' : 'Deposit card & join Wonder Trade'}
                  </button>
                  {wonderState?.status === 'refunded' && (
                    <span className="muted" style={{ fontSize: 12 }}>Your card was returned to your wallet.</span>
                  )}
                </>
              )}
            </div>
          )}

          {wmode !== 'wonder' && (<>
          {wmode === 'specific' && (
            <div className="field">
              <label>Stake</label>
              <div className="wager-kinds wager-kinds-two">
                <button type="button" className={`wager-opt ${wkind === 'crypto' ? 'on' : ''}`} onClick={() => onWkind('crypto')}>
                  <span className="coin" style={{ width: 22, height: 22 }} />
                  SOL
                </button>
                <button type="button" className={`wager-opt ${wkind === 'card' ? 'on' : ''}`} onClick={() => onWkind('card')}>
                  <Icon name="cards" size={22} />
                  Stake card
                </button>
              </div>
            </div>
          )}

          {wkind === 'crypto' && (
            <div className="field">
              <label htmlFor="amt">{wmode === 'random' ? 'Stake (SOL)' : 'Amount (SOL)'}</label>
              <input
                id="amt"
                className="input"
                type="number"
                min={0.001}
                step={0.01}
                value={wamount}
                onChange={(e) => onWamount(Number(e.target.value))}
              />
              <div className="stake-quick">
                {[0.01, 0.05, 0.1, 0.5].map((n) => (
                  <button key={n} type="button" className={`btn${wamount === n ? ' accent' : ''}`} aria-pressed={wamount === n} onClick={() => onWamount(n)}>{n}</button>
                ))}
              </div>
              <span className="muted" style={{ fontSize: 12 }}>
                Both players stake {wamount} SOL to escrow before the battle. Winner takes the pot minus 2.5%.
                {wmode === 'random' && ' To stake a card, challenge a trainer.'}
              </span>
            </div>
          )}

          {wkind === 'card' && (
            <div className="field">
              <label>Pick a card to stake (you battle with it too)</label>
              {playableCards.length === 0 ? (
                <span className="muted" style={{ fontSize: 13 }}>
                  No playable cards yet. <Link href="/add-card">Add one</Link>.
                </span>
              ) : (
                <div className="mini-cards">
                  {playableCards.map((c) => (
                    <button
                      key={c.assetId}
                      type="button"
                      className={`mini-card ${wcard === c.assetId ? 'on' : ''}`}
                      onClick={() => onWcard(c.assetId)}
                      title={c.cardName}
                    >
                      {iconSprite(c.speciesId!) && (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={iconSprite(c.speciesId!)} alt={c.speciesId!} style={{ imageRendering: 'pixelated' }} />
                      )}
                      <span>{c.speciesId}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {wmode === 'random' ? (
            searching ? (
              <div className="row">
                <button type="button" className="btn danger" onClick={onCancelSearch}>Cancel search</button>
                <span className="badge"><span className="spinner" style={{ marginRight: 6 }} />Searching for an equal staker…</span>
              </div>
            ) : (
              <button type="button" className="btn accent block glow" onClick={onFindWagerMatch} disabled={wamount <= 0}>
                <Icon name="sword" size={16} /> Find wager match
              </button>
            )
          ) : (
            !nego && (
              <button
                type="button"
                className="btn accent block"
                onClick={onSendChallenge}
                disabled={!wagerReady || busy}
              >
                {busy ? 'Sending…' : 'Send challenge'}
              </button>
            )
          )}
          </>)}

          {(nego || (wmode === 'specific' && oppKey)) && (
            <VsPanel me={me} opp={oppUser} oppFallbackKey={oppKey} oppFallbackName={oppName} />
          )}

          {nego && (
            <div className="game-panel stack" style={{ gap: 12, background: 'var(--panel-2)' }}>
              <div className="row between">
                <strong>Negotiation</strong>
                <span className="badge accent">{nego.status}</span>
              </div>
              <div className="row" style={{ gap: 8 }}>
                <span className="muted" style={{ fontSize: 13 }}>On the line:</span>
                <WagerChip w={nego.wager} assets={assets} onChain currency="SOL" />
              </div>
              {nego.wager.type === 'crypto' && (
                <span className="muted" style={{ fontSize: 12 }}>
                  Each player stakes {formatCryptoWager(nego.wager.amount ?? 0, true, 'SOL')} to escrow before the battle starts.
                </span>
              )}
              <div className="nego-accept">
                <span className="accept-side">
                  <span className={`accept-dot ${myAccepted ? 'yes' : ''}`} /> You {myAccepted ? 'accepted' : '—'}
                </span>
                <span className="accept-side">
                  <span className={`accept-dot ${oppAccepted ? 'yes' : ''}`} /> Opponent {oppAccepted ? 'accepted' : '—'}
                </span>
              </div>
              {nego.status !== 'REJECTED' && nego.status !== 'EXPIRED' && (
                <div className="row">
                  <button type="button" className="btn accent" onClick={onAccept} disabled={myAccepted}>
                    {myAccepted ? 'Accepted' : 'Accept terms'}
                  </button>
                  <button type="button" className="btn secondary" onClick={onCounter}>Counter with current stake</button>
                  <button type="button" className="btn ghost" onClick={onReject}>Reject</button>
                </div>
              )}
              <span className="muted" style={{ fontSize: 12 }}>
                Change the stake above, then <strong>Counter</strong> to send new terms. When both accept, the battle starts automatically.
              </span>
            </div>
          )}
        </div>
      </div>

      <WagerBanner />
    </div>
  );
}
