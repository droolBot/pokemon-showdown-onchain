'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { PageHero } from './PageHero';

/** A page that needs a wallet, seen signed out: what it is for, and a sign-in that comes back here. */
export function SignInGate({ title, text, host = 'oak' }: { title: string; text: string; host?: string }) {
  const path = usePathname();
  return (
    <section className="gate">
      <PageHero title={title} subtitle={text} host={host} actions={<Link href={`/login?next=${encodeURIComponent(path)}`} className="btn accent xl">Sign in</Link>} />
    </section>
  );
}
