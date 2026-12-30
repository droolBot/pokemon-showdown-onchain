'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useWallet } from '@solana/wallet-adapter-react';
import { X } from 'lucide-react';
import { Scan } from '@/components/Scan';
import { Overlay } from '@/components/ui/Overlay';
import { cardTitle } from '@/lib/cardLook';
import './receipt.css';

export type Receipt = { name: string; image: string | null; priceSol: number | null; signature: string; assetId: string };

const short = (s: string) => `${s.slice(0, 6)}…${s.slice(-6)}`;

/** Ask the chain (DAS, through our RPC proxy) who owns the card now and what its NFT shows. */
async function readAsset(id: string): Promise<{ owner: string | null; image: string | null; name: string | null }> {
  const r = await fetch('/api/rpc?cluster=devnet', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'getAsset', params: { id } }),
  }).then((x) => x.json());
  const a = r?.result;
  return { owner: a?.ownership?.owner ?? null, image: a?.content?.links?.image ?? null, name: a?.content?.metadata?.name ?? null };
}

/**
 * Shown once a purchase is confirmed: the card's NFT as the chain sees it, who owns it now
 * (checked on-chain, not taken from our database), and links to the transaction and the NFT
 * on public explorers, so a buyer can see for themselves that the card really arrived.
 */
export function PurchaseReceipt({ receipt, onClose }: { receipt: Receipt | null; onClose: () => void }) {
  const { publicKey } = useWallet();
  const me = publicKey?.toBase58() ?? null;
  const [asset, setAsset] = useState<{ owner: string | null; image: string | null; name: string | null } | null>(null);
  const [checking, setChecking] = useState(false);

  useEffect(() => {
    if (!receipt) return;
    setAsset(null);
    setChecking(true);
    let stop = false;
    (async () => {
      // the indexer can trail the confirmed transaction by a few seconds
      for (let i = 0; i < 10 && !stop; i++) {
        const a = await readAsset(receipt.assetId).catch(() => null);
        if (a && !stop) setAsset(a);
        if (a?.owner && a.owner === me) break;
        await new Promise((r) => setTimeout(r, 2500));
      }
      if (!stop) setChecking(false);
    })();
    return () => { stop = true; };
  }, [receipt, me]);

  if (!receipt) return null;
  const owned = !!me && asset?.owner === me;
  const image = asset?.image ?? receipt.image;

  return (
    <Overlay label="Purchase receipt" onClose={onClose}>
      <div className="rc">
        <button type="button" className="overlay-x" onClick={onClose} aria-label="Close"><X size={20} aria-hidden /></button>
        <Scan url={image} w={720} alt="" loading="eager" />
        <div className="rc-body">
          <h2>{cardTitle(asset?.name ?? receipt.name)}</h2>
          <p>{owned ? 'It’s in your wallet. We checked on chain.' : checking ? <><span className="spinner" aria-hidden /> Paid. Checking on chain that the card arrived…</> : 'Paid and confirmed. The card index is a little behind: check the links below in a minute.'}</p>
          <dl className="facts">
            {receipt.priceSol != null && <div><dt>Paid</dt><dd>{receipt.priceSol} SOL</dd></div>}
            <div><dt>Transaction</dt><dd><a href={`https://solscan.io/tx/${receipt.signature}?cluster=devnet`} target="_blank" rel="noopener noreferrer">{short(receipt.signature)}</a></dd></div>
            <div><dt>Card on Solana</dt><dd><a href={`https://explorer.solana.com/address/${receipt.assetId}?cluster=devnet`} target="_blank" rel="noopener noreferrer">{short(receipt.assetId)}</a></dd></div>
            <div><dt>Network</dt><dd>Devnet, test SOL</dd></div>
          </dl>
          <div className="rc-actions">
            <Link href={`/collection?card=${receipt.assetId}`} className="btn accent">See how it fights</Link>
            <button type="button" className="btn" onClick={onClose}>Back to the market</button>
          </div>
        </div>
      </div>
    </Overlay>
  );
}
