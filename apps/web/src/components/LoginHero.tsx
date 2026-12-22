'use client';

import { useContext, useState } from 'react';
import Link from 'next/link';
import { useWallet } from '@solana/wallet-adapter-react';
import { FadeIn } from '@/components/motion';
import { PrivySlot, useNetwork, useSession } from '@/components/Providers';
import { WalletPicker } from '@/components/WalletPicker';
import { clientConfig } from '@/lib/clientConfig';

// Privy (email, Google, wallets) only when the app has a Privy app id; else wallet sign-in alone.
const PRIVY_APP_ID = process.env.NEXT_PUBLIC_PRIVY_APP_ID ?? '';

const FEATURES = [
  { h: 'Your cards fight', p: 'Each Pokémon card cNFT in your wallet battles as that Pokémon.' },
  { h: '6v6 battles', p: 'Pokémon Showdown rules, played live against another trainer.' },
  { h: 'Stake SOL or a card', p: 'Escrow holds the stakes and pays the winner when the battle ends.' },
] as const;

/** Sign-in: pick a wallet from the ones this browser has, approve one message, done. */
export function LoginHero() {
  const { pubkey, signedIn, signingIn, pending } = useSession();
  const { wallet, connected } = useWallet();
  const network = useNetwork();
  const privySlot = useContext(PrivySlot);
  const [open, setOpen] = useState(false);

  const label = signingIn
    ? 'Approve the message in your wallet…'
    : pending
      ? `Connecting ${pending}…`
      : signedIn
        ? 'Signed in'
        : 'Choose a wallet';

  return (
    <div className="login-page fx-content">
      <div className="login-split">
        <FadeIn className="login-hero-panel">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className="login-host" src={`${clientConfig.spriteHost}/trainers/oak.png`} alt="" />
          <h1>Your cards.<br />Your arena.</h1>
          <p className="lede">
            {PRIVY_APP_ID
              ? 'Sign in with email, Google or the Solana wallet that holds your Pokémon cards. No wallet yet? You get one.'
              : 'Sign in with the Solana wallet that holds your Pokémon cards.'}
          </p>
          <ul className="login-features">
            {FEATURES.map((f) => (
              <li key={f.h} className="login-feature">
                <strong>{f.h}</strong>
                <span>{f.p}</span>
              </li>
            ))}
          </ul>
        </FadeIn>

        <FadeIn delay={0.12}>
          <div className="login-card-premium">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img className="login-mark" src="/art/game/ball.png" alt="" width={56} height={56} />
            <h2>Sign in</h2>
            <p className="muted" style={{ textAlign: 'center', margin: '0 auto', maxWidth: 330, fontSize: 14 }}>
              {PRIVY_APP_ID
                ? 'Use a one-time code from your email, Google, or your wallet. It\u2019s free and sends no transaction.'
                : <>Your wallet signs one message to prove it&apos;s yours. It&apos;s free and sends no transaction.</>}
              {network && <> Cards load from Solana {network.mode}.</>}
            </p>

            {PRIVY_APP_ID && !signedIn && (
              <div style={{ marginTop: 18 }}>
                <div ref={privySlot} />{/* Privy (mounted app-wide in Providers) renders its button here */}
                <p className="muted" style={{ margin: '18px 0 0', fontSize: 12, textAlign: 'center' }}>or sign in with your wallet directly</p>
              </div>
            )}

            <div className="login-steps">
              <div className={`login-step ${connected ? 'done' : ''}`}>
                <span className="n">{connected ? '✓' : '1'}</span>
                <div>
                  <strong>Pick your wallet</strong>
                  <div className="muted" style={{ fontSize: 12 }}>
                    {connected && pubkey ? `${wallet?.adapter.name ?? 'Wallet'}, ${pubkey.slice(0, 4)}…${pubkey.slice(-4)}` : 'From the wallets this browser has'}
                  </div>
                </div>
              </div>
              <div className={`login-step ${signedIn ? 'done' : ''}`}>
                <span className="n">{signedIn ? '✓' : '2'}</span>
                <div>
                  <strong>Approve the sign-in message</strong>
                  <div className="muted" style={{ fontSize: 12 }}>Each wallet keeps its own cards, team and history here</div>
                </div>
              </div>
            </div>

            <div className="wp-anchor" style={{ marginTop: 14 }}>
              <button
                type="button"
                className={`btn ${PRIVY_APP_ID ? 'secondary' : 'accent'} block`}
                data-wp-trigger
                aria-expanded={open}
                aria-haspopup="dialog"
                disabled={signedIn}
                onClick={() => setOpen((o) => !o)}
              >
                {label}
              </button>
              {open && !signedIn && <WalletPicker onClose={() => setOpen(false)} />}
            </div>

            <p className="muted" style={{ marginTop: 16, fontSize: 12, textAlign: 'center' }}>
              No cards yet? Buy one on the <Link href="/market">market</Link> once you&apos;re in.
            </p>
          </div>
        </FadeIn>
      </div>
    </div>
  );
}
