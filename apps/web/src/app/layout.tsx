import type { Metadata, Viewport } from 'next';
import { Mona_Sans } from 'next/font/google';
import './globals.css';
import './premium.css';
import './pokedex/pokedex.css';
import './overworld.css';
import './theme-global.css';
import './tall-grass.css';
import './game.css';
import './loupe.css';
import { Providers } from '@/components/Providers';
import { AppDataProvider } from '@/components/AppDataProvider';
import { AppShell } from '@/components/AppShell';
import { NavBar } from '@/components/NavBar';
import { PokeLoader } from '@/components/PokeLoader';
import { BackendBanner } from '@/components/BackendBanner';
import { PageSprites } from '@/components/PageSprites';
import { BottomNav } from '@/components/BottomNav';
import TargetCursor from '@/components/reactbits/TargetCursor';
import { AfterMount } from '@/components/AfterMount';

// the new look's one typeface; only pages in that look download it
const mona = Mona_Sans({ subsets: ['latin'], axes: ['wdth'], variable: '--font-mona', preload: false });

const DESCRIPTION =
  'Battle with the Pokémon cards in your Solana wallet. Stake SOL or a card in a 6v6 battle, and escrow pays the winner.';

export const metadata: Metadata = {
  // Absolute base for the OG/Twitter image URLs (the public front door).
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL || 'https://pktcg.vercel.app'),
  title: { default: 'Pokémon Showdown Onchain', template: '%s · Pokémon Showdown Onchain' },
  description: DESCRIPTION,
  applicationName: 'Pokémon Showdown Onchain',
  openGraph: { type: 'website', siteName: 'Pokémon Showdown Onchain', title: 'Pokémon Showdown Onchain', description: DESCRIPTION },
  twitter: { card: 'summary_large_image', title: 'Pokémon Showdown Onchain', description: DESCRIPTION },
};

// cover: the bar at the bottom reaches the edge of the screen and pads itself above the home indicator
export const viewport: Viewport = { themeColor: '#ffe76a', viewportFit: 'cover' };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={mona.variable}>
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
          <AppShell>
            <PokeLoader />
            <NavBar />
            <div className="container app-main">
              <BackendBanner />
              <main id="main-content">{children}</main>
            </div>
            <BottomNav />
          </AppShell>
          </AppDataProvider>
        </Providers>
      </body>
    </html>
  );
}
