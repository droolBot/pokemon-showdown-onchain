import type { Metadata, Viewport } from 'next';
import './globals.css';
import './premium.css';
import './pokedex/pokedex.css';
import './overworld.css';
import './theme-global.css';
import { Providers } from '@/components/Providers';
import { AppDataProvider } from '@/components/AppDataProvider';
import { NavBar } from '@/components/NavBar';
import { PokeLoader } from '@/components/PokeLoader';
import { BackendBanner } from '@/components/BackendBanner';
import { PageSprites } from '@/components/PageSprites';
import { BottomNav } from '@/components/BottomNav';
import TargetCursor from '@/components/reactbits/TargetCursor';
import { AfterMount } from '@/components/AfterMount';

const DESCRIPTION =
  'Pokémon Showdown onchain — wager SOL or stake cards in 6v6 battles. Your team is the cNFTs in your Solana wallet.';

export const metadata: Metadata = {
  // Absolute base for the OG/Twitter image URLs (the public front door).
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL || 'https://pktcg.vercel.app'),
  title: { default: 'Pokémon Showdown Onchain', template: '%s · Pokémon Showdown Onchain' },
  description: DESCRIPTION,
  applicationName: 'Pokémon Showdown Onchain',
  openGraph: { type: 'website', siteName: 'Pokémon Showdown Onchain', title: 'Pokémon Showdown Onchain', description: DESCRIPTION },
  twitter: { card: 'summary_large_image', title: 'Pokémon Showdown Onchain', description: DESCRIPTION },
};

export const viewport: Viewport = { themeColor: '#ece6d8' };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        {/* Shippori Mincho B1 (headings, figures) + Zen Kaku Gothic New (UI) — see theme-global.css */}
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Shippori+Mincho+B1:wght@400;500;600;700;800&family=Zen+Kaku+Gothic+New:wght@400;500;700;900&display=swap"
        />
      </head>
      <body>
        <PageSprites />
        {/* mounted after hydration: it renders nothing on touch devices, which the server can't know */}
        <AfterMount>
        <TargetCursor
          spinDuration={2.2}
          hideDefaultCursor
          parallaxOn
          hoverDuration={0.35}
          cursorColor="#0a0a0c"
          cursorColorOnTarget="#e3120b"
        />
        </AfterMount>
        <Providers>
          <AppDataProvider>
          <div className="app-shell">
            <PokeLoader />
            <NavBar />
            <div className="container app-main">
              <BackendBanner />
              <main id="main-content">{children}</main>
            </div>
            <BottomNav />
          </div>
          </AppDataProvider>
        </Providers>
      </body>
    </html>
  );
}
