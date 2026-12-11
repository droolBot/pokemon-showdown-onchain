'use client';

import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { useSession } from '@/components/Providers';
import { LoginHero } from '@/components/LoginHero';

export default function LoginPage() {
  const { signedIn } = useSession();
  const router = useRouter();

  // signed in: go to ?next= when it is a page of this site, else the dashboard
  useEffect(() => {
    if (!signedIn) return;
    const next = new URLSearchParams(window.location.search).get('next') ?? '';
    router.replace(/^\/(?!\/)[\w\-/]*$/.test(next) && next !== '/login' ? next : '/dashboard');
  }, [signedIn, router]);

  return <LoginHero />;
}
