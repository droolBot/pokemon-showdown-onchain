import Link from 'next/link';
import { PadFrame } from '@/components/pad/PadChrome';

export default function RestrictedPage() {
  return (
    <PadFrame kicker="■ AVAILABILITY" title="No region wall in this app">
      <div className="pad-prose">
        <p>Some launchpads refuse visitors from the United States, the United Kingdom, or sanctioned places with a hard block. This site does not. The page is here so that job has a public answer.</p>
        <p>Launches are mainnet Solana transactions you sign yourself. If the law where you are says you cannot use a token launchpad, do not use this one. Nothing on the site is an offer to people who are not allowed to take it.</p>
        <p><Link href="/markets">Back to markets</Link></p>
      </div>
    </PadFrame>
  );
}
