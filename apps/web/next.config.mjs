import createMDX from '@next/mdx';
import remarkGfm from 'remark-gfm';

/** Keep a code fence's title (```json Response) on the <code> element, so the docs can show it. */
function remarkCodeTitle() {
  return (tree) => {
    const walk = (node) => {
      if (node.type === 'code' && node.meta) {
        node.data = { ...node.data, hProperties: { ...node.data?.hProperties, 'data-title': node.meta } };
      }
      node.children?.forEach(walk);
    };
    walk(tree);
  };
}

const withMDX = createMDX({ options: { remarkPlugins: [remarkGfm, remarkCodeTitle] } });

/**
 * Production security headers. The CSP is intentionally permissive on
 * script/style (Next's inline runtime + Solana wallet adapters need it) and on
 * connect/img (we talk to many RPC, Socket.IO, marketplace and sprite hosts) —
 * a CSP that breaks the app is worse than none — but it locks down the
 * high-value vectors: framing (clickjacking), object/embed, and base-uri.
 */
// Dev needs ws:/http: for the local Socket.IO + HMR connections; production
// locks connect-src to TLS only (RPC over https, battle-service over wss).
const isProd = process.env.NODE_ENV === 'production';
const connectSrc = isProd ? "'self' https: wss:" : "'self' https: wss: http: ws:";

const CSP = [
  "default-src 'self'",
  // Privy's sign-in runs Cloudflare Turnstile; its auth frame is covered by frame-src below.
  "script-src 'self' 'unsafe-inline' 'unsafe-eval' https://challenges.cloudflare.com",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' https://fonts.gstatic.com data:",
  "img-src 'self' data: blob: https:",
  `connect-src ${connectSrc}`,
  // Frames WE embed. Wallet SDKs (Solflare's web wallet, WalletConnect), the Vercel Toolbar and Privy
  // each open a full-screen https frame; a blocked one paints Chrome's grey "This content is blocked"
  // over the whole site. Who may frame US is frame-ancestors below, which stays 'none'.
  "frame-src 'self' https:",
  "frame-ancestors 'none'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
].join('; ');

const securityHeaders = [
  { key: 'Content-Security-Policy', value: CSP },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
  { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains; preload' },
  { key: 'X-DNS-Prefetch-Control', value: 'on' },
];

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // the docs (/docs) are .mdx pages
  pageExtensions: ['ts', 'tsx', 'mdx'],
  poweredByHeader: false,
  async headers() {
    return [
      { source: '/:path*', headers: securityHeaders },
      // the feature films and posters are versioned (?v= in FeatureFilms): cache them for a year
      { source: '/media/:path*', headers: [{ key: 'Cache-Control', value: 'public, max-age=31536000, s-maxage=31536000, immutable' }] },
      // painted art rarely changes: fresh for a day, then served stale while it revalidates
      { source: '/art/:path*', headers: [{ key: 'Cache-Control', value: 'public, max-age=86400, s-maxage=3600, stale-while-revalidate=604800' }] },
    ];
  },
  // Our workspace packages ship TS source — Next must transpile them.
  transpilePackages: [
    '@battler/core',
    '@battler/card-parser',
    '@battler/das',
    '@battler/ingest',
    '@battler/repositories',
    '@battler/server-kit',
  ],
  // Keep heavy / native server-only deps out of the bundle (required at runtime).
  serverExternalPackages: [
    'pg',
    'ioredis',
    'pino',
    'prom-client',
    '@pkmn/sim',
    '@pkmn/dex',
  ],
  // The app never uses next/image. Turning the optimizer off makes /_next/image
  // 404 before any decoding — it carried unauthenticated-RCE advisories on every
  // Next 14 release (GHSA-2xp9-vwfh-vxw4 AVIF, GHSA-2464-fhr4-w9xw SVG) and could
  // fetch attacker files via our own /api/cardimg proxy.
  images: { unoptimized: true },
  // Our workspace packages are NodeNext TS source: they import siblings with a
  // `.js` extension (e.g. `export * from './config.js'`). tsx resolves that to
  // `.ts` automatically; webpack does not, so map `.js` requests to TS sources
  // first (falling back to real `.js`/`.jsx` for node_modules).
  webpack: (config) => {
    config.resolve.extensionAlias = {
      ...(config.resolve.extensionAlias ?? {}),
      '.js': ['.ts', '.tsx', '.js', '.jsx'],
      '.mjs': ['.mts', '.mjs'],
    };
    // Privy imports this only inside a Farcaster mini app (in a try/catch); we are not one.
    config.resolve.alias = { ...(config.resolve.alias ?? {}), '@farcaster/mini-app-solana': false };
    return config;
  },
};

export default withMDX(nextConfig);
