'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useWallet } from '@solana/wallet-adapter-react';
import { CheckCircle2, ExternalLink, Loader2, X } from 'lucide-react';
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

  useEffect(() => {
    if (!receipt) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [receipt, onClose]);

  if (!receipt) return null;
  const owned = !!me && asset?.owner === me;
  const image = asset?.image ?? receipt.image;

  // portaled: a transformed ancestor on the page would trap position:fixed (and the bottom bar would sit on top)
  return createPortal(
    <div className="rc-backdrop" onClick={onClose}>
      <div className="rc" role="dialog" aria-modal="true" aria-label="Purchase receipt" onClick={(e) => e.stopPropagation()}>
        <button type="button" className="rc-close" onClick={onClose} aria-label="Close"><X size={18} /></button>
        <div className="rc-card">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {image ? <img src={image} alt={receipt.name} /> : <div className="rc-noimg" />}
        </div>
        <div className="rc-body">
          <p className="rc-status"><CheckCircle2 size={18} aria-hidden /> Purchase confirmed on Solana devnet</p>
          <h2>{asset?.name ?? receipt.name}</h2>
          <dl>
            {receipt.priceSol != null && (<><dt>Paid</dt><dd>{receipt.priceSol} SOL <small>(devnet test SOL)</small></dd></>)}
            <dt>Owner</dt>
            <dd className={owned ? 'rc-ok' : undefined}>
              {owned ? (
                <><CheckCircle2 size={15} aria-hidden /> Your wallet, checked on-chain</>
              ) : checking ? (
                <><Loader2 size={15} className="rc-spin" aria-hidden /> Checking on-chain…</>
              ) : (
                <>The transaction is confirmed; the NFT indexer hasn&apos;t caught up yet. Check the links below in a minute.</>
              )}
            </dd>
            <dt>Transaction</dt>
            <dd><a href={`https://solscan.io/tx/${receipt.signature}?cluster=devnet`} target="_blank" rel="noopener noreferrer">{short(receipt.signature)} <ExternalLink size={13} aria-hidden /></a></dd>
            <dt>Card NFT</dt>
            <dd><a href={`https://explorer.solana.com/address/${receipt.assetId}?cluster=devnet`} target="_blank" rel="noopener noreferrer">{short(receipt.assetId)} <ExternalLink size={13} aria-hidden /></a></dd>
          </dl>
          <div className="rc-actions">
            <Link href="/collection" className="btn accent">See it in your collection</Link>
            <button type="button" className="btn secondary" onClick={onClose}>Keep shopping</button>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
