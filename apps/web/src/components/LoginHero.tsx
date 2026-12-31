'use client';

import { useContext } from 'react';
import Link from 'next/link';
import { useWallet } from '@solana/wallet-adapter-react';
import { PrivySlot, useSession } from '@/components/Providers';
import { WalletPicker } from '@/components/WalletPicker';
import './account.css';

// Privy (email, Google, wallets) only when the app has a Privy app id; else wallet sign-in alone.
const PRIVY_APP_ID = process.env.NEXT_PUBLIC_PRIVY_APP_ID ?? '';

/** Sign-in: approve one message, done. The light on your card comes on with your wallet. */
export function LoginHero() {
  const { signedIn } = useSession();
  const { connected } = useWallet();
  const privySlot = useContext(PrivySlot);

  return (
    <section className="login-page">
      <div className="li-form">
        <h1>Sign in</h1>
        <p className="li-lede">
          {PRIVY_APP_ID
            ? 'Use your email, Google, or the Solana wallet that holds your cards. No wallet yet? You get one.'
            : 'Use the Solana wallet that holds your Pokémon cards.'}
        </p>
        {/* Privy (mounted app-wide in Providers) renders its button here */}
        {PRIVY_APP_ID && !signedIn && <div className="li-privy" ref={privySlot} />}
        <WalletPicker title={PRIVY_APP_ID ? 'Or straight from your wallet' : 'Your wallets'} />
        <p className="li-note">
          Your wallet signs one message to prove it’s yours. It’s free and sends no transaction. No cards yet? Get your first
          on the <Link href="/market">market</Link>.
        </p>
      </div>
      <div className={`li-pic${connected || signedIn ? ' is-lit' : ''}`} aria-hidden>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/art/match-one-800.avif" srcSet="/art/match-one-800.avif 800w, /art/match-one-1600.avif 1600w" sizes="(max-width: 960px) 100vw, 112vh" width={1600} height={1600} alt="" />
      </div>
    </section>
  );
}
