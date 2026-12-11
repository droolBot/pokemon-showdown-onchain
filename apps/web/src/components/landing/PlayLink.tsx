'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useSession } from '@/components/Providers';

/** The landing's main button: sign in, or straight to your dashboard once you are signed in. */
export function PlayLink({ className }: { className: string }) {
  const { signedIn } = useSession();
  const [mounted, setMounted] = useState(false); // the session is browser-only: match SSR first
  useEffect(() => setMounted(true), []);
  const inside = mounted && signedIn;
  return (
    <Link href={inside ? '/dashboard' : '/login'} className={className}>
      {inside ? 'Open your dashboard' : 'Connect & play'}
    </Link>
  );
}
