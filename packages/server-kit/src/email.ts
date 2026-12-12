import { logger } from './logger.js';

/**
 * Transactional email through Resend's HTTP API (server code only). Without RESEND_API_KEY it
 * sends nothing and returns false, so every caller works the same with or without email set up.
 * EMAIL_FROM must be an address on a domain verified in Resend.
 */
export async function sendEmail(msg: { to: string; subject: string; text: string }): Promise<boolean> {
  const key = process.env.RESEND_API_KEY?.trim();
  if (!key) return false;
  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' },
      body: JSON.stringify({
        from: process.env.EMAIL_FROM?.trim() || 'Pokemon Showdown Onchain <onboarding@resend.dev>',
        to: [msg.to],
        subject: msg.subject,
        text: `${msg.text}\n\n—\nPokémon Showdown Onchain · ${appUrl()}\nTurn these emails off in Settings: ${appUrl()}/settings`,
      }),
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) logger.warn({ status: res.status, body: (await res.text()).slice(0, 200) }, 'email send failed');
    return res.ok;
  } catch (err) {
    logger.warn({ err }, 'email send failed');
    return false;
  }
}

/** The public site address used in email links. */
export function appUrl(): string {
  return (process.env.PUBLIC_APP_URL?.trim() || 'https://pktcg.vercel.app').replace(/\/$/, '');
}
