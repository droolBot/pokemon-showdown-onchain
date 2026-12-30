/** The servers write "Wager off — the stakes went back". On a page that is two sentences. */
export const plain = (said: string) => said.replace(/ — (\w)/g, (_, c: string) => `. ${c.toUpperCase()}`);

/** Why a transaction didn't go through, in words a player can act on. `again` is what to do next: it may have gone out all the same, so not a plain "try again". */
export function txError(e: unknown, declined = 'You declined the transaction.', before = '', again = 'Check your wallet before you try again.'): string {
  const m = e instanceof Error ? e.message : '';
  if (/user rejected|rejected the request/i.test(m)) return declined;
  return before + (
    /failed on-chain|^transaction failed/i.test(m) ? 'The transaction failed on-chain. Nothing was charged.'
    : /insufficient (lamports|funds for (fee|rent))|no record of a prior credit/i.test(m) ? 'There isn’t enough SOL in your wallet.'
    : /custom program error: 0x1\b/i.test(m) ? 'There isn’t enough in your wallet for this.'
    : /simulation failed/i.test(m) ? `Solana turned the transaction down, so nothing was charged. ${again}`
    : /failed to (get|fetch)|network ?error|\b(429|50[0-4])\b|timed? ?out/i.test(m) ? `Solana didn’t answer. ${again}`
    : m || `Something went wrong. ${again}`);
}

/** The same for a purchase. Once the wallet was asked (`paying`), the payment may land whatever failed after that. */
export function buyError(e: unknown, paying: boolean): string {
  const text = txError(e);
  return !paying || /^(You declined|The card is yours|There isn’t)|nothing was charged/i.test(text) ? text
    : `${text.replace(/\w$/, '$&.')} If SOL left your wallet, the card appears once it confirms.`;
}
