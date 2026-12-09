'use client';

import { useState } from 'react';
import type { MechanicModule, MechanicDemoProps } from '../launch/types.js';
import { RESERVE_FEE_BPS } from '../launch/cardReserve';
import { PAD_ON_DEVNET, QUOTE_SYMBOL } from '../launch/cluster';

/**
 * Card reserve — a coin is a normal token themed on a Pokémon; half of the fees
 * it earns auto-buy that Pokémon's cheapest graded card into a locked reserve.
 */
const meta = {
  id: 'fee-funded-card-reserve',
  name: 'Card reserve (fees auto-buy a card)',
  description: `A normal token themed on a Pokémon. ${RESERVE_FEE_BPS / 100}% of its trading fees auto-buy that Pokémon's card into a locked reserve.`,
  category: 'pairing' as const,
  requiresWallet: false,
};

type Preview = { target: string; card: { kind?: string; mint: string; name: string; image: string; priceSol: number } | null };

const WHERE = PAD_ON_DEVNET ? 'devnet card market' : 'Magic Eden (Collector Crypt)';

function Demo(_props: MechanicDemoProps) {
  const [target, setTarget] = useState('Charizard');
  const [busy, setBusy] = useState(false);
  const [res, setRes] = useState<Preview | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const look = async () => {
    setBusy(true);
    setErr(null);
    try {
      const r = await fetch(`/api/launch/reserve/preview?target=${encodeURIComponent(target)}`);
      const body = (await r.json()) as Preview & { error?: string };
      if (!r.ok) throw new Error(body.error || 'lookup failed');
      setRes(body);
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'lookup failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="ow-mech-demo">
      <ol className="pad-prose">
        <li>You launch a coin themed on a Pokémon — e.g. &ldquo;I&apos;d rather die Charizard&rdquo; — and pick <b>Charizard</b> as its reserve card.</li>
        <li>People buy and sell it like any other token. They get the token, not a slice of a card.</li>
        <li>Every trade pays the pool fee. {RESERVE_FEE_BPS / 100}% of what the pad earns from your coin goes to its reserve; the rest goes to the platform.</li>
        <li>When the reserve can afford it, the server buys the cheapest Charizard card on the {WHERE} and locks it in the reserve.</li>
        <li>The coin page shows the reserve: {QUOTE_SYMBOL} saved, the next card it will buy, and every card bought with its transaction.</li>
      </ol>

      <div className="pad-note" style={{ display: 'grid', gap: 6, margin: '12px 0' }}>
        <div><b>Reserve:</b> the coin&apos;s savings jar plus its card shelf. Fees fill the jar; the jar buys one specific card at a time and the card stays on the shelf. It backs the coin with real cards, the way Phygitals backs each NFT with a card in its vault.</div>
        <div><b>Gacha:</b> a random pull: you pay and get whatever card comes out. The reserve never gambles; it buys the exact Pokémon the creator picked.</div>
        <div><b>Vault:</b> the app&apos;s custodial wallet. On devnet it holds the market&apos;s stock and listed cards and signs each sale. On mainnet the physical cards sit in Phygitals&apos; / Collector Crypt&apos;s vaults and the NFT is the claim on them.</div>
        {PAD_ON_DEVNET && <div>Right now everything runs on <b>devnet</b>: test SOL, test cards, nothing real is bought.</div>}
      </div>

      <div className="ow-form">
        <label className="ow-field">
          <span>What would a reserve buy right now?</span>
          <input value={target} onChange={(e) => setTarget(e.target.value)} placeholder="e.g. Charizard" maxLength={24} />
        </label>
        <div className="ow-mech-actions">
          <button className="ow-btn ow-btn-blue" onClick={look} disabled={busy || !target.trim()}>
            {busy ? 'Checking listings…' : 'Find the next card'}
          </button>
        </div>
        {err && <p className="ow-mech-status ow-status-err">{err}</p>}
        {res && !res.card && (
          <p className="ow-empty">No {res.target} card on the {WHERE} right now.</p>
        )}
        {res?.card && (
          <a
            className="pad-reserve-next"
            href={PAD_ON_DEVNET ? `/market?q=${encodeURIComponent(res.target)}` : `https://magiceden.io/item-details/${res.card.mint}`}
            target={PAD_ON_DEVNET ? undefined : '_blank'}
            rel="noreferrer"
          >
            {res.card.image && <img src={res.card.image} alt="" width={72} height={100} />}
            <span>
              <b>{res.card.name}</b>
              <br />
              {res.card.priceSol.toFixed(3)} SOL {PAD_ON_DEVNET ? (res.card.kind === 'player' ? '· player listing' : '· house print') : 'on Magic Eden'}
            </span>
          </a>
        )}
      </div>
    </div>
  );
}

export const cardReserve: MechanicModule = { meta, Demo };
