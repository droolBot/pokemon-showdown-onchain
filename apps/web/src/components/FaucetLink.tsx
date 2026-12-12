'use client';

import { useState } from 'react';

/** Devnet only: the faucet asks for your address, so offer to copy it next to the link. */
export function FaucetLink({ address }: { address?: string | null }) {
  const [copied, setCopied] = useState(false);
  const copy = () => {
    if (!address) return;
    navigator.clipboard.writeText(address).then(
      () => { setCopied(true); window.setTimeout(() => setCopied(false), 1400); },
      () => window.prompt('Copy your address', address), // clipboard blocked: let them copy it by hand
    );
  };
  return (
    <>
      Need test SOL?{' '}
      {address && (
        <>
          <button type="button" className="link-btn" onClick={copy}>{copied ? 'Address copied' : 'Copy your address'}</button>
          {', paste it at '}
        </>
      )}
      <a href="https://faucet.solana.com" target="_blank" rel="noopener noreferrer">faucet.solana.com</a>
      {address ? ' and choose devnet.' : ' (choose devnet). It’s free.'}
    </>
  );
}
