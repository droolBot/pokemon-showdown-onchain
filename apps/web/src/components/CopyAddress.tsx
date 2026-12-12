'use client';

import { useState, type MouseEvent } from 'react';
import { Check, Copy } from 'lucide-react';

/** A wallet address shown short; click copies the whole address. */
export function CopyAddress({ address, className = '' }: { address: string; className?: string }) {
  const [copied, setCopied] = useState(false);
  const copy = (e: MouseEvent) => {
    e.preventDefault();
    e.stopPropagation(); // inside menus and links: copy, don't navigate or close
    navigator.clipboard.writeText(address).then(
      () => { setCopied(true); window.setTimeout(() => setCopied(false), 1400); },
      () => window.prompt('Copy your address', address), // clipboard blocked: copy it by hand
    );
  };
  return (
    <button type="button" className={`copy-addr ${className}`} onClick={copy} title={address} aria-label={copied ? 'Address copied' : `Copy wallet address ${address}`}>
      {address.slice(0, 4)}…{address.slice(-4)}
      {copied ? <Check size={13} aria-hidden /> : <Copy size={13} aria-hidden />}
      {copied && <span className="copy-addr-done">Copied</span>}
    </button>
  );
}
