import Link from 'next/link';
import { PadFrame } from '@/components/pad/PadChrome';
import { PAD_ON_DEVNET, QUOTE_SYMBOL } from '@/lib/launch/cluster';

const SECTIONS = [
  ['launch', 'Launch'],
  ['curve', 'Curve and graduation'],
  ['quote', 'Quote asset'],
  ['trading', 'Trading'],
  ['fees', 'Fees'],
  ['migration', 'Migration'],
  ['risks', 'Risks'],
  ['programs', 'Programs'],
];

export default function DocsPage() {
  return (
    <PadFrame title="How the pad works" lede={`One shared Meteora config. Every coin is quoted in ${QUOTE_SYMBOL}.`}>
      {PAD_ON_DEVNET && (
        <p className="ow-empty">
          The pad runs on <strong>devnet</strong> right now: coins trade against free test SOL, the curve opens near
          20 SOL and graduates near 200 SOL, and each coin&apos;s reserve buys test cards from the devnet card market.
          The SV151 numbers below are the mainnet setup the pad switches to later.
        </p>
      )}
      <div className="pad-docs">
        <nav className="pad-docs-nav" aria-label="Docs sections">
          {SECTIONS.map(([id, label]) => (
            <a key={id} href={`#${id}`}>{label}</a>
          ))}
        </nav>
        <div className="pad-prose">
          <section id="launch">
            <h2>Launch</h2>
            <p>You name the coin, set a ticker, description, image, and optional links, then sign one transaction. The server creates the mint key, builds <code>createPool</code> against the shared PoolConfig, and broadcasts only after your wallet signs. The mint secret is not sent to the browser.</p>
            <p>An optional dev buy spends {QUOTE_SYMBOL} from the same wallet in that transaction. Leave it empty to launch with no first buy.</p>
            <p>Until the shared pool config is live, the form lets you fill everything in and preview the curve, but it will not send a pool transaction.</p>
          </section>
          <section id="curve">
            <h2>Curve and graduation</h2>
            {PAD_ON_DEVNET ? (
              <p>Supply is 1,000,000,000 tokens with 6 decimals. On devnet the curve opens at a market cap of about 20 SOL and graduates at about 200 SOL, so faucet SOL goes a long way.</p>
            ) : (
              <p>Supply is 1,000,000,000 tokens with 6 decimals. The curve opens at a market cap of about 8,567.5 SV151 and graduates at about 228,466.6 SV151. Those quote units are the $3,000 and $80,000 targets at the SV151 price used when the numbers were chosen. A later SV151 price does not rewrite a config that was already created.</p>
            )}
            <p>The coin page shows price, market cap, volume, and how full the curve is. At graduation the pool can move to a Meteora DAMM v2 pool. Liquidity there is 50% partner permanent and 50% creator permanent.</p>
          </section>
          <section id="quote">
            <h2>Quote asset</h2>
            {PAD_ON_DEVNET ? (
              <p>On devnet every coin is paired with test SOL from the faucet. Test SOL has no price, so the board shows no dollar amounts.</p>
            ) : (
              <>
                <p>The quote mint is SV151 <code>SV151D5pjygAKA8aJJcKzm4wFnRX5G92Fye94jQJk7g</code>. There is no second quote. The quote page is the SV151 card: price, and the markets paired with it.</p>
                <p>USD figures on the board use a Jupiter price print. If that print is missing, quote amounts still show and dollar amounts stay blank.</p>
              </>
            )}
          </section>
          <section id="trading">
            <h2>Trading</h2>
            <p>A new pool is a Meteora dynamic bonding curve. Wallets and routers that support DBC can trade it. This site shows the curve, a price chart built from swaps and spot snapshots, and the recent tape. The coin page also has a buy and sell panel: the server builds the swap and your wallet signs it.</p>
          </section>
          <section id="fees">
            <h2>Fees</h2>
            <p>Swap fee starts at 400 bps and eases toward 250 bps (exponential, 60 periods, duration 300). Dynamic fee is on. The creator share of the DBC trading fee is 0. Fees are claimed by the card-reserve wallet: half goes to the treasury <code>21vUy4XiTRGhrRF7EwaagRHspvk6zQzzfWahuPXpTwEo</code>, the other half stays in the coin&apos;s reserve and buys the card the creator picked. Pool creation fee is 0. Migration skim is 0. The graduated pool fee tier is 1% (FixedBps100).</p>
          </section>
          <section id="migration">
            <h2>Migration</h2>
            <p>Once the quote reserve reaches the migration threshold, a Meteora keeper (or anyone) can migrate the pool to DAMM v2. The board’s Graduating filter lists curves at least halfway there. Graduated lists pools the program has marked migrated.</p>
          </section>
          <section id="risks">
            <h2>Risks</h2>
            <ul>
              <li>These are crypto tokens. You can lose what you spend.</li>
              <li>The curve price is set by trading, not by a promise of $3,000 or $80,000 forever. Those dollars were the quote-unit targets at one SV151 print.</li>
              <li>Smart-contract risk includes Meteora’s DBC and DAMM v2 programs.</li>
              <li>Metadata is served by this app. If the site is down, wallets may not load the image.</li>
              <li>Nothing here is investment, legal, or tax advice.</li>
            </ul>
            <p>Availability notes live on the <Link href="/restricted">restricted</Link> page. This app does not geo-block.</p>
          </section>
          <section id="programs">
            <h2>Programs</h2>
            <p>DBC program <code>dbcij3LWUppWqq96dh6gJWwBifmcGfLSB5D4DuSMaqN</code>. Confirm the PoolConfig pubkey on the <Link href="/security">security</Link> page after it is created. The admin route <code>POST /api/launch/config</code> is the one-time <code>createConfig</code>. It is not sent from CI and not sent by the launch form.</p>
          </section>
        </div>
      </div>
    </PadFrame>
  );
}
