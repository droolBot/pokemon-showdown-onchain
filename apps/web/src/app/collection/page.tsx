import type { Viewport } from 'next';
import { Collection } from '@/components/collection/Collection';

export const metadata = { title: 'Collection' };
export const viewport: Viewport = { themeColor: '#1c1a17' }; // the room before a card colours it

export default function Page() {
  return <Collection />;
}
