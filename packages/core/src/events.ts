/**
 * Socket.IO event catalog (typed). Documented in EVENTS.md. The battle service
 * is authoritative: clients send only choices/intents, never game state.
 */

import type { WagerTerms, NegotiationStatus } from './match.js';

/** Validated choice grammar the server accepts (see battle-service). */
export type BattleChoice = string; // "move 1".."move 4" | "switch 1".."switch 6" | "pass" | "default"

/** What each Pokémon of a team comes out of: its card's picture, where there is one, and its types. */
export type Cast = Record<string, { card?: string; types: string[] }>;

// ---- client → server ----
export interface ClientToServerEvents {
  'queue:join': (p: { teamAssetIds: string[] }) => void;
  'queue:leave': () => void;
  /** Random WAGER matchmaking: queue with a stake; paired with a random equal staker. */
  'queue:joinWager': (p: { wager: WagerTerms }) => void;
  'queue:leaveWager': () => void;
  'battle:join': (p: { roomId: string }) => void;
  'battle:choice': (p: { roomId: string; choice: BattleChoice }) => void;
  'battle:reconnect': (p: { roomId: string }) => void;
  'negotiation:propose': (p: { challengeId: string; wager: WagerTerms }) => void;
  'negotiation:accept': (p: { challengeId: string }) => void;
  'negotiation:reject': (p: { challengeId: string }) => void;
  /** Client → server: a confirmed SOL stake deposit to escrow (on-chain wager). */
  'wager:deposit': (p: { roomId: string; signature: string }) => void;
  // ---- Wonder Trade: deposit a card cNFT, receive a random other trainer's ----
  /** Ask for an unsigned deposit transaction moving `assetId` into escrow. */
  'wonder:intent': (p: { assetId: string }) => void;
  /** The signed deposit landed on-chain — verify and enter the queue. */
  'wonder:join': (p: { assetId: string; signature: string }) => void;
  /** Leave the queue; escrow refunds the card. */
  'wonder:leave': () => void;
}

// ---- server → client ----
export interface ServerToClientEvents {
  'queue:waiting': (p: { since: number }) => void;
  'battle:matched': (p: { roomId: string; opponent: string; wager: WagerTerms }) => void;
  /** Before the first line: which side is yours, and the card and types of every Pokémon in both teams. `cast` is by "species level", which is how the lines name whoever comes out. (Both teams are public from the start: the sim's team preview lists them.) */
  'battle:cast': (p: { roomId: string; you: 'p1' | 'p2'; cast: Record<'p1' | 'p2', Cast> }) => void;
  /** Raw Showdown protocol lines for this player's side. */
  'battle:protocol': (p: { roomId: string; lines: string[] }) => void;
  'battle:request': (p: { roomId: string; request: unknown }) => void;
  'battle:turn': (p: { roomId: string; turn: number; deadline: number }) => void;
  /** `matchId` opens /api/match/:id/verify. */
  'battle:end': (p: { roomId: string; matchId: string; winner: string | null; reason: string }) => void;
  /** Some seconds after battle:end on devnet: `record` is the Solana account that now holds every turn of the battle. */
  'battle:record': (p: { roomId: string; record: string }) => void;
  'battle:error': (p: { roomId?: string; message: string }) => void;
  'negotiation:update': (p: {
    challengeId: string;
    challengerPubkey: string;
    challengeePubkey: string;
    status: NegotiationStatus;
    wager: WagerTerms;
    challengerAccepted: boolean;
    challengeeAccepted: boolean;
  }) => void;
  'negotiation:locked': (p: { challengeId: string; roomId: string; wager: WagerTerms; startsAt: number; opponent?: string }) => void;
  /** Server → client: an on-chain wager needs each player to stake to escrow first. Sent again on every new connection until the stake is in. */
  'wager:awaiting-deposit': (p: {
    roomId: string; escrow: string; lamports: number; cluster: string;
    /** Card wager: the staked card; `cardTx` (unsigned deposit) goes only to its owner. */
    assetId?: string; cardTx?: string;
  }) => void;
  /**
   * Server → client: deposit progress + battle start once both have staked. `signature` is set when this is the last
   * word on that payment (counted, sent back or refused); without it, report the payment again after reconnecting.
   */
  'wager:deposit-update': (p: { roomId: string; youDeposited: boolean; bothDeposited: boolean; message?: string; signature?: string }) => void;
  /** Server → client: unsigned Wonder Trade deposit tx to sign + send. */
  'wonder:tx': (p: { assetId: string; txBase64: string; escrow: string }) => void;
  /** Server → client: Wonder Trade progress (queued / matched / refunded / error). */
  'wonder:update': (p: {
    status: 'queued' | 'matched' | 'refunded' | 'error';
    message?: string;
    receivedAssetId?: string;
    swapSig?: string;
  }) => void;
}

export interface SocketData {
  pubkey: string;
}
