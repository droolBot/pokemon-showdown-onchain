import type { Metadata, Viewport } from 'next';
import { Archivo } from 'next/font/google';
import './ui.css';
import { Providers } from '@/components/Providers';
import { AppDataProvider } from '@/components/AppDataProvider';
import { NavBar } from '@/components/NavBar';
import { BackendBanner } from '@/components/BackendBanner';
import { BottomNav } from '@/components/BottomNav';
import TargetCursor from '@/components/reactbits/TargetCursor';
import { AfterMount } from '@/components/AfterMount';

// one typeface for everything: headings use its wide cut (ui.css)
const archivo = Archivo({ subsets: ['latin'], axes: ['wdth'], variable: '--font-archivo', display: 'swap' });

const DESCRIPTION =
  'Launch a coin and half of its trading fees buy Pokémon cards into a public reserve. Your cards fight as their Pokémon, for SOL or for the cards themselves.';

export const metadata: Metadata = {
  // Absolute base for the OG/Twitter image URLs (the public front door).
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL || 'https://pktcg.vercel.app'),
  title: { default: 'Pokémon Showdown Onchain', template: '%s | Pokémon Showdown Onchain' },
  description: DESCRIPTION,
  applicationName: 'Pokémon Showdown Onchain',
  openGraph: { type: 'website', siteName: 'Pokémon Showdown Onchain', title: 'Pokémon Showdown Onchain', description: DESCRIPTION },
  twitter: { card: 'summary_large_image', title: 'Pokémon Showdown Onchain', description: DESCRIPTION },
};

// cover: the bar at the bottom reaches the edge of the screen and pads itself above the home indicator
export const viewport: Viewport = { themeColor: '#0a0a0a', viewportFit: 'cover' };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={archivo.variable}>
      <body>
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
