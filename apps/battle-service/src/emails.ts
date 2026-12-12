import type { SettlementOutcome, WagerTerms } from '@battler/core';
import { clusterForNetwork, logger, sendEmail } from '@battler/server-kit';
import { getEffectiveDasSettings } from '@battler/ingest';
import { users } from '@battler/repositories';

const sol = (lamports: number) => `${(lamports / 1e9).toLocaleString('en-US', { maximumFractionDigits: 6 })} SOL`;

/**
 * After a settled battle: each player with an email gets the result (unless they turned battle
 * emails off), and the winner a payout receipt when escrow paid out (unless they turned those off).
 * Never throws — a failed email must not touch the match.
 */
export async function emailMatchResult(m: {
  winner: string;
  loser: string;
  wager: WagerTerms;
  outcome: SettlementOutcome;
}): Promise<void> {
  try {
    const [w, l] = await Promise.all([users.getAccount(m.winner), users.getAccount(m.loser)]);
    if (!w?.email && !l?.email) return;
    const names = new Map((await users.getPublicUsers([m.winner, m.loser])).map((u) => [u.pubkey, u.username]));
    const name = (pk: string) => (names.get(pk) ? `@${names.get(pk)}` : `${pk.slice(0, 4)}…${pk.slice(-4)}`);
    const stake =
      m.wager.type === 'crypto' && m.wager.amount ? `${sol(m.wager.amount)} each` : m.wager.type === 'card' ? 'a card' : 'nothing';

    if (w?.email && w.emailBattles) {
      await sendEmail({ to: w.email, subject: `You beat ${name(m.loser)}`, text: `You won your battle against ${name(m.loser)}. Stake: ${stake}.` });
    }
    if (l?.email && l.emailBattles) {
      await sendEmail({ to: l.email, subject: `${name(m.winner)} won this one`, text: `You lost your battle against ${name(m.winner)}. Stake: ${stake}.` });
    }

    const paid = (m.outcome.payout ?? 0) > 0 || !!m.outcome.cardTransferred;
    if (w?.email && w.emailPayouts && paid) {
      const cluster = clusterForNetwork((await getEffectiveDasSettings()).mode);
      const lines = [
        `Escrow paid you for your win against ${name(m.loser)}.`,
        m.outcome.payout ? `Paid: ${sol(m.outcome.payout)} (platform fee ${sol(m.outcome.feeTaken)})` : '',
        m.outcome.cardTransferred ? `Card: ${m.outcome.cardTransferred.assetId}` : '',
        `To wallet: ${m.winner}`,
        m.outcome.payoutSig
          ? `Transaction: https://explorer.solana.com/tx/${m.outcome.payoutSig}${cluster === 'devnet' ? '?cluster=devnet' : ''}`
          : '',
      ];
      await sendEmail({ to: w.email, subject: 'Payout receipt', text: lines.filter(Boolean).join('\n') });
    }
  } catch (err) {
    logger.warn({ err }, 'match emails failed');
  }
}
