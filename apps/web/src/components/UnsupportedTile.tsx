'use client';

import { useState } from 'react';
import type { UnsupportedAsset } from '@/lib/api';

const REASON: Record<UnsupportedAsset['reason'], [label: string, hint: string]> = {
  wrong_collection: ['Unsupported collection', 'A compressed NFT from a collection the app doesn’t support for battle yet.'],
  not_compressed: ['Not a cNFT', 'A regular NFT. Cards that fight are compressed ones.'],
  not_a_pokemon: ['Not a Pokémon', 'An Energy or Trainer card, or a name with no Pokémon in it.'],
};

/** Something in the wallet that can't fight, and why. */
export function UnsupportedTile({ asset }: { asset: UnsupportedAsset }) {
  const [broken, setBroken] = useState(false);
  const [label, hint] = REASON[asset.reason];
  return (
    <li title={hint}>
      {asset.image && !broken
        // eslint-disable-next-line @next/next/no-img-element
        ? <img src={asset.image} alt="" loading="lazy" onError={() => setBroken(true)} />
        : <i aria-hidden />}
      <strong>{asset.name}</strong>
      <span>{label}</span>
    </li>
  );
}
