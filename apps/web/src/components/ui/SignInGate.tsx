'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

/** A page that needs a wallet, seen signed out: what it is for, and a sign-in that comes back here. */
export function SignInGate({ title, text }: { title: string; text: string }) {
  const path = usePathname();
  return (
    <section className="gate">
      <div>
        <h1>{title}</h1>
        <p>{text}</p>
        <Link href={`/login?next=${encodeURIComponent(path)}`} className="btn accent xl">Sign in</Link>
      </div>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/art/match-one-800.avif" alt="" width={800} height={800} />
    </section>
  );
}
