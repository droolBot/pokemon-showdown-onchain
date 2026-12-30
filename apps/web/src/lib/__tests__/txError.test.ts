import { describe, expect, it } from 'vitest';
import { buyError, plain, txError } from '../txError';

const NO_ANSWER = 'Solana didn’t answer. Check your wallet before you try again.';

describe('txError', () => {
  it.each([
    ['User rejected the request.', 'You declined the transaction.'],
    ['failed to get recent blockhash: Error: 502 Bad Gateway: {"error":"upstream RPC unreachable"}', NO_ANSWER],
    ['Failed to fetch', NO_ANSWER],
    ['Transaction failed on-chain.', 'The transaction failed on-chain. Nothing was charged.'],
    ['transaction failed: {"InstructionError":[2,{"Custom":502}]}', 'The transaction failed on-chain. Nothing was charged.'],
    ['Transaction simulation failed: Attempt to debit an account but found no record of a prior credit.', 'There isn’t enough SOL in your wallet.'],
    ['Simulation failed. \nMessage: … custom program error: 0x1. \nLogs: ["Transfer: insufficient lamports 100, need 50000000"]', 'There isn’t enough SOL in your wallet.'],
    ['Transaction simulation failed: Error processing Instruction 0: custom program error: 0x1', 'There isn’t enough in your wallet for this.'],
    ['Simulation failed. \nMessage: … custom program error: 0x1771. \nLogs: ["consumed 504 of 200000 compute units"]', 'Solana turned the transaction down, so nothing was charged. Check your wallet before you try again.'],
    ['transaction 5xYz was not confirmed in time', 'transaction 5xYz was not confirmed in time'],
  ])('%s', (said, words) => expect(txError(new Error(said))).toBe(words));

  it('puts what failed in front, but not when the player declined', () => {
    expect(txError(new Error('Failed to fetch'), 'No stake.', 'Stake failed: ', 'Reload.')).toBe('Stake failed: Solana didn’t answer. Reload.');
    expect(txError(new Error('User rejected the request.'), 'No stake.', 'Stake failed: ')).toBe('No stake.');
  });
});

describe('buyError', () => {
  it('says the card may still come, but only once the wallet was asked', () => {
    expect(buyError(new Error('This card was just sold'), false)).toBe('This card was just sold');
    expect(buyError(new Error('Request failed: 504'), true)).toBe(NO_ANSWER + ' If SOL left your wallet, the card appears once it confirms.');
    expect(buyError(new Error('Payment not verified'), true)).toBe('Payment not verified. If SOL left your wallet, the card appears once it confirms.');
  });
  it.each(['User rejected the request.', 'Transaction failed on-chain.', 'The card is yours. It shows in your collection in a minute.', 'insufficient lamports 1, need 2'])('nothing to wait for: %s', (said) =>
    expect(buyError(new Error(said), true)).not.toContain('If SOL left'));
});

it('plain makes two sentences of a dash', () =>
  expect(plain('Your card landed after the wager was cancelled — it has been returned.')).toBe('Your card landed after the wager was cancelled. It has been returned.'));
