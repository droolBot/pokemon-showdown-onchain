'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useConnection } from '@solana/wallet-adapter-react';
import { LAMPORTS_PER_SOL, PublicKey } from '@solana/web3.js';
import type { WagerTerms } from '@battler/core';
import type { CollectionCard } from '@battler/das';
import { useAppData } from '@/components/AppDataProvider';
import { CardPicker } from '@/components/CardPicker';
import { Fighter } from '@/components/Fighter';
import { Num } from '@/components/Num';
import { Scan } from '@/components/Scan';
import { OpponentPicker } from '@/components/social/OpponentPicker';
import type { AssetsResponse, PublicUser } from '@/lib/api';
import { cardTitle } from '@/lib/cardLook';
import { payout } from '@/lib/payout';
import { Room } from './Room';
import { short } from './shared';
import './lobby.css';

export interface NegoView {
  status: string;
  wager: WagerTerms;
  challengerAccepted: boolean;
  challengeeAccepted: boolean;
}

type Mode = 'random' | 'specific' | 'wonder';
const MODES: [Mode, string][] = [['random', 'Random match'], ['specific', 'Challenge'], ['wonder', 'Wonder Trade']];
const STAKES = [0.01, 0.05, 0.1, 0.5];
const sol = (n: number, max = 4) => `${n.toLocaleString('en-US', { maximumFractionDigits: max })} SOL`;

/**
 * Before a battle: the room it is fought in, with who is in it, what each side puts up and what is in the
 * pot. Your light is on once your side is ready, theirs once they have said yes. Beside it one ticket:
 * your stake, what happens to the money, and the button.
 */
export function BattleLobby({
  pubkey, status, oppKey, oppName, onOpponent, wmode, onWmode, onFindWagerMatch, wkind, onWkind, wamount, onWamount,
  wcard, onWcard, playableCards, wagerReady, busy, staking, onSendChallenge, nego, myAccepted, oppAccepted, incomingChallenge,
  onAccept, onCounter, onReject, assets, me, oppUser, wonderCard, onWonderCard, onWonderJoin, onWonderLeave, wonderBusy, wonderState,
}: {
  pubkey: string | null;
  status: string;
  oppKey: string;
  oppName: string | null;
  onOpponent: (key: string, name: string | null) => void;
  wmode: Mode;
  onWmode: (m: Mode) => void;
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
  /** a stake is still being put in: no second battle until that one is settled */
  staking: boolean;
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
  const { teamIds } = useAppData();
  // the signed-in wallet's SOL, read from the cluster (the session wallet, so it works for any sign-in)
  const { connection } = useConnection();
  const [balance, setBalance] = useState<number | null>(null);
  useEffect(() => {
    if (!pubkey) return;
    let alive = true;
    const load = () => { connection.getBalance(new PublicKey(pubkey), 'confirmed').then((l) => alive && setBalance(l / LAMPORTS_PER_SOL)).catch(() => {}); };
    load();
    window.addEventListener('balance-refresh', load);
    return () => { alive = false; window.removeEventListener('balance-refresh', load); };
  }, [connection, pubkey]);

  const cardOf = (id: string | null | undefined) => assets?.cards.find((c) => c.assetId === id);
  const mode: Mode = nego ? 'specific' : wmode; // a challenge on the table comes first
  const wonder = mode === 'wonder';
  const staked = nego ? (nego.wager.type === 'card' ? nego.wager.assetId : null) : wkind === 'card' ? wcard : null;
  const card = cardOf(wonder ? wonderCard : staked);
  const byCard = !wonder && (nego ? nego.wager.type === 'card' : wkind === 'card');
  const theirCard = byCard && !!nego && !card;
  const amount = nego?.wager.type === 'crypto' ? (nego.wager.amount ?? 0) / LAMPORTS_PER_SOL : wamount;
  const pay = payout(byCard || !(amount > 0) ? 0 : amount);

  const lead = cardOf(teamIds[0])?.speciesId;
  const noTeam = !!assets && teamIds.length === 0;
  const over = (n: number) => balance !== null && n > balance; // more than the wallet holds
  const tooMuch = wkind === 'crypto' && over(wamount), cantPay = !byCard && over(amount);
  const foe = oppUser?.username ?? oppName ?? (oppKey ? short(oppKey) : null);
  const mine = me?.username ?? (pubkey ? short(pubkey) : 'You');
  const got = wonderState?.status === 'matched' ? cardOf(wonderState.receivedAssetId) : undefined;

  const lit = nego ? (myAccepted ? (oppAccepted ? undefined : 'a') : oppAccepted ? 'b' : 'off')
    : wonder ? (wonderState?.status === 'matched' ? undefined : card || wonderState?.status === 'queued' ? 'a' : 'off') : 'a';

  const stake = (
    <>
      {mode === 'specific' && (
        <div className="segmented" role="group" aria-label="What you stake">
          <button type="button" className={wkind === 'crypto' ? 'on' : undefined} aria-pressed={wkind === 'crypto'} onClick={() => onWkind('crypto')}>Stake SOL</button>
          <button type="button" className={wkind === 'card' ? 'on' : undefined} aria-pressed={wkind === 'card'} onClick={() => onWkind('card')}>Stake a card</button>
        </div>
      )}
      {mode === 'specific' && wkind === 'card' ? <CardPicker cards={playableCards} value={wcard} onPick={onWcard} label="The card you stake" /> : (
        <div className="field">
          <div className="lb-label">
            <label htmlFor="amt">Your stake</label>
            <span id="amt-b" className={tooMuch ? 'down' : 'muted'}>{balance === null ? '' : tooMuch ? `You only have ${sol(balance, 3)}` : `You have ${sol(balance, 3)}`}</span>
          </div>
          <div className="lb-amt">
            <input id="amt" className="input" type="number" inputMode="decimal" min={0.001} step={0.01} value={wamount} onChange={(e) => onWamount(Number(e.target.value))} aria-describedby="amt-b" />
            <span aria-hidden>SOL</span>
          </div>
          <div className="lb-quick">
            {STAKES.map((n) => <button key={n} type="button" className="btn sm" aria-pressed={wamount === n} onClick={() => onWamount(n)}>{n}</button>)}
          </div>
        </div>
      )}
    </>
  );

  // over the button: what just happened, or else what the button does
  const said = status !== 'Ready' && status !== 'Connected to battle server';
  const line = (
    <p className={said ? 'lb-status' : 'fine muted'} role="status">
      {said ? status
        : wonder ? 'A swap can’t be undone.'
        : nego ? (cantPay ? `This stake is more than the ${sol(balance!, 3)} you have. Offer different terms.` : 'When you have both accepted, your wallet asks for the stake and the battle starts.')
        : mode === 'random' ? 'Your wallet asks for the stake once someone is found. Cards can be staked in a challenge.'
        : 'They need this page open and a saved team to answer you.'}
    </p>
  );

  return (
    <div className="lb">
      <header className="lb-head">
        <h1>{nego ? (incomingChallenge ? `${foe ?? 'A trainer'} challenges you` : `You challenged ${foe ?? 'a trainer'}`) : 'Battle'}</h1>
        {!nego && (
          <div className="segmented" role="group" aria-label="Kind of battle">
            {MODES.map(([m, name]) => (
              <button key={m} type="button" className={wmode === m ? 'on' : undefined} aria-pressed={wmode === m}
                onClick={() => { onWmode(m); if (m === 'random' && wkind === 'card') onWkind('crypto'); }}>{name}</button>
            ))}
          </div>
        )}
      </header>

      <section className="lb-room" aria-label={wonder ? 'The trade' : 'The battle'}>
        <div className="lb-stage" data-lit={lit}>
          <Room />
          {wonder || (byCard && !theirCard)
            ? card && <Scan key={card.assetId} className="scan lb-card is-a" url={card.cardImageUrl} w={720} alt={cardTitle(card.cardName, card.set)} loading="eager" />
            : lead && <div key={lead} className="stands is-turned"><Fighter species={lead} /></div>}
          {wonder && (got
            ? <Scan className="scan lb-card is-b" url={got.cardImageUrl} w={720} alt={cardTitle(got.cardName, got.set)} loading="eager" />
            : <span className="scan-none lb-card is-b"><span className="ball" aria-hidden /></span>)}
        </div>
        <dl className="lb-who">
          <div>
            <dt>{wonder ? (card ? cardTitle(card.cardName, card.set) : 'Your card') : mine}</dt>
            <dd>{wonder ? (wonderState?.status === 'queued' ? 'in escrow' : 'the one you give away')
              : nego ? (myAccepted ? 'You accepted' : 'You haven’t accepted yet')
              : byCard ? (card ? `stakes ${cardTitle(card.cardName, card.set)}` : 'stakes a card')
              : `puts in ${sol(amount)}`}</dd>
            {!wonder && !nego && lead && <dd><Link href="/team">Edit team</Link></dd>}
          </div>
          <div className="is-pot">
            <dt>{wonder ? 'Swap' : byCard ? 'One card' : <><Num value={pay.pot} digits={4} /> SOL</>}</dt>
            <dd>{wonder ? 'both at once' : 'the pot'}</dd>
          </div>
          <div>
            <dt>{wonder ? (got ? cardTitle(got.cardName, got.set) : 'A card you can’t see yet') : foe ?? (mode === 'random' ? 'A random trainer' : 'Your opponent')}</dt>
            <dd>{wonder ? (got ? 'is yours now' : 'from another trainer')
              : nego ? (oppAccepted ? 'They accepted' : 'They haven’t accepted yet')
              : theirCard || !byCard ? (mode === 'random' ? 'stakes the same' : foe ? `puts in ${sol(amount)}${oppUser ? `, rating ${oppUser.rating}` : ''}` : 'nobody yet')
              : foe ? 'puts in nothing' : 'nobody yet'}</dd>
          </div>
        </dl>
      </section>

      <div className="lb-cols">
        <div className="lb-form">
          {wonder ? (
            wonderState?.status === 'queued' ? <p className="lb-say">Your card is in escrow. The moment another trainer puts one in, the two swap and theirs arrives in your wallet.</p>
              : wonderState?.status === 'matched' ? <p className="lb-say">The trade is done. <Link href="/collection">See your new card</Link></p>
              : <div className="field"><label>The card you give away</label><CardPicker cards={playableCards} value={wonderCard} onPick={onWonderCard} label="The card you give away" /></div>
          ) : (
            <>
              {mode === 'specific' && !nego && (
                <OpponentPicker selectedPubkey={oppKey} selectedName={oppName} onSelect={onOpponent} onClear={() => onOpponent('', null)} />
              )}
              {nego ? (
                <>
                  <p className="lb-say">
                    {byCard ? (theirCard ? <>{foe} puts up a card. Win, and it moves to your wallet. <a href={`https://explorer.solana.com/address/${nego.wager.assetId}?cluster=devnet`} target="_blank" rel="noopener noreferrer">See which card it is</a></> : 'Your card is at stake. Lose, and it goes to their wallet.')
                      : `Both of you put in ${sol(amount)}. The winner gets the pot, less the fee.`}
                  </p>
                  <details className="lb-counter">
                    <summary className="btn"><span>Offer different terms</span><span>Keep the terms</span></summary>
                    {stake}
                    <button type="button" className="btn accent xl block" disabled={wkind === 'card' ? !wcard : !(wamount > 0) || tooMuch}
                      onClick={(e) => { onCounter(); const d = e.currentTarget.closest('details')!; d.open = false; d.querySelector('summary')!.focus(); }}>Send new terms</button>
                  </details>
                </>
              ) : stake}
            </>
          )}
        </div>

        <aside className="lb-ticket">
          {wonder ? (
            <>
              <dl>
                <div><dt>You get</dt><dd>A random card</dd></div>
                <div><dt>Our fee</dt><dd>None</dd></div>
                <div><dt>Nobody comes</dt><dd>Leave, and it’s returned</dd></div>
              </dl>
              {line}
              {wonderState?.status === 'queued'
                ? <button type="button" className="btn xl block" onClick={onWonderLeave}>Take my card back</button>
                : <button type="button" className="btn accent xl block" onClick={onWonderJoin} disabled={!wonderCard || wonderBusy}>{wonderBusy ? 'Putting it in escrow…' : 'Put it in escrow'}</button>}
            </>
          ) : (
            <>
              <dl>
                {byCard ? (
                  <>
                    <div><dt>If you win</dt><dd>{theirCard ? 'The card is yours' : 'You keep your card'}</dd></div>
                    <div><dt>If they win</dt><dd>{theirCard ? 'They keep it' : 'They get your card'}</dd></div>
                    <div><dt>Our fee</dt><dd>None</dd></div>
                  </>
                ) : (
                  <>
                    <div><dt>The winner gets</dt><dd><Num value={pay.winner} digits={5} /> SOL</dd></div>
                    <div><dt>Our fee, 2.5%</dt><dd><Num value={pay.fee} digits={5} /> SOL</dd></div>
                    <div><dt>A tie</dt><dd>Stakes go back</dd></div>
                  </>
                )}
              </dl>
              {line}
              {nego ? (
                <>
                  <button type="button" className="btn accent xl block" onClick={onAccept} disabled={myAccepted || cantPay}>{myAccepted ? 'Accepted' : 'Accept and battle'}</button>
                  <button type="button" className="btn block" onClick={onReject}>{incomingChallenge ? 'Decline' : 'Take it back'}</button>
                </>
              ) : noTeam ? <Link href="/team" className="btn accent xl block">Choose your team first</Link>
                : mode === 'random' ? <button type="button" className="btn accent xl block" onClick={onFindWagerMatch} disabled={busy || staking || !(wamount > 0) || tooMuch}>Find a match</button>
                : <button type="button" className="btn accent xl block" onClick={onSendChallenge} disabled={!wagerReady || busy || staking || tooMuch}>{busy ? 'Sending…' : 'Send the challenge'}</button>}
            </>
          )}
        </aside>
      </div>
    </div>
  );
}
