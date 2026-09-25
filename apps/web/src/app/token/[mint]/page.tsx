'use client';

import { CoinView } from '@/components/pad/CoinView';

export default function TokenPage({ params }: { params: { mint: string } }) {
  return <CoinView mint={params.mint} />;
}
