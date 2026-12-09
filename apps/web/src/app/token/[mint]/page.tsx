'use client';

import { use } from 'react';
import { CoinView } from '@/components/pad/CoinView';

export default function TokenPage({ params }: { params: Promise<{ mint: string }> }) {
  const { mint } = use(params);
  return <CoinView mint={mint} />;
}
