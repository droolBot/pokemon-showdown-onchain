# Pokémon Showdown Onchain — Project Context / Handoff

> Full state of the project as of **2026-07-16**. Written as a handoff for any
> developer or AI assistant (Cursor etc.) picking this codebase up. Read this
> before changing anything money-related.

---

## 1. What this is

A Pokémon Showdown–style battler where your team is the **Pokémon card cNFTs in
your Solana wallet**. Cards are read on-chain (Helius DAS), derived into
battle-ready Pokémon, and fought 6v6 server-authoritative. Players wager
**devnet SOL or the cards themselves**; winner takes the pot (2.5% fee to the
treasury). There is a devnet marketplace that sells **real devnet cNFTs**
cloned from the mainnet Phygitals collection, and a Wonder Trade (random card
swap through escrow).

**Currently devnet-first.** Network mode (devnet/mainnet) is runtime-switchable
in Settings (stored in Redis). Mock mode was removed.

## 2. Live deployment (Railway — production)

| Service | URL / id | Notes |
|---|---|---|
| web (Next.js 14) | `https://web-production-c3ed5.up.railway.app` | service `28422287-704b-4428-bdbd-bfa047e3275e` |
| battle (Socket.IO) | `https://battle-production-9067.up.railway.app` | service `8a44f33b-50c1-46dd-b371-ebe2073156e6` |
| Postgres | internal `${{Postgres.DATABASE_URL}}` | schema = `db/schema.sql` (18 tables) |
| Redis | internal `${{Redis.REDIS_URL}}` | settings, rate limits, queues, img cache |

- Railway project `pokemon-showdown` (`9abc86ca-e6cc-41e6-8ab7-bc8b70af77a7`),
  env `production` (`b08c9ea8-2837-4b96-80c9-eb5580dc9bd2`), workspace
  "captmathur's Projects".
- **Deploys**: `railway up --service web|battle` (CLI, project token) uploads
  the working tree. Builds use `Dockerfile.web` / `Dockerfile.battle`, selected
  by the per-service variable `RAILWAY_DOCKERFILE_PATH`. Base image must stay
  **node:22** (pnpm 11 needs Node ≥ 22.13). Both bind Railway's `$PORT`.
- The client resolves the battle-socket URL at runtime from `/api/config`
  (server env `BATTLE_WS_PUBLIC_URL`) — no rebuild needed to repoint it.
- **Legacy, to be deleted by the owner**: Vercel (`pokemon-showdown-onchain`),
  Render (`showdown-onchain-battle`), Neon PG. They still run with **burned
  (leaked) JWT/log secrets** — see §7.

## 3. Repo layout (pnpm monorepo)

```
apps/
  web/              Next.js 14 App Router — UI + all HTTP APIs (src/app/api/*)
  battle-service/   long-lived Socket.IO server — matchmaking, battles, escrow,
                    Wonder Trade (cannot run on serverless)
packages/
  core/             shared types (events.ts = socket contract), fee math
  card-parser/      card name -> species/playability (normalizeCardName)
  das/              Helius DAS client + asset classification
  ingest/           owner-collection sync, team re-verification, DAS settings
  battle-engine/    Showdown wrapper
  settlement/       money: SOL escrow, Bubblegum cNFT transfer, atomic payout
  repositories/     Postgres repos (users, friends, teams, matches, challenges,
                    wonder_trades, devnet_market_*, assets, escrow ledgers)
  server-kit/       config (zod env), pg pool, redis, logger, settings
db/schema.sql       applied by scripts/dev-postgres.mjs locally; loaded once in prod
scripts/            one-off ops + runnable checks (see §8)
```

## 4. The money paths (all real on-chain on devnet)

### 4.1 Marketplace buy — ATOMIC (one transaction)
`apps/web/src/lib/server/devnetMarket.ts`
- `buildDevnetBuyTx(listingId, buyer)` composes **one tx**:
  `[SystemProgram.transfer(buyer→treasury, price), bubblegumTransfer(vault copy → buyer)]`,
  **pre-signs the vault half** (`tx.partialSign(vault)`), returns
  `{ txBase64, assetId, ... }`. It refuses to build unless the vault actually
  holds an on-chain copy (checked via DAS).
- Client (`apps/web/src/app/market/page.tsx`) deserializes, **must NOT touch
  the blockhash** (it would invalidate the vault signature), co-signs via the
  wallet, submits. Money and card land together or the whole tx reverts —
  raced double-sells fail on-chain (stale leaf proof) and refund by construction.
  If the wallet popup sits > ~1 min the blockhash expires → clean failure → retry.
- `confirmDevnetPurchase({listingId, buyer, signature, assetId})` verifies the
  payment on-chain, polls DAS until the buyer owns `assetId`, decrements stock,
  records the purchase. **Self-purchase guard**: the operator's wallet IS the
  treasury (`21vUy4XiTRGhrRF7EwaagRHspvk6zQzzfWahuPXpTwEo`); buying from itself
  nets `-fee`, so the amount check is skipped when `buyer === treasury`
  (tx must still exist, succeed, and be signed by the buyer).

### 4.2 SOL wager battles (custodial escrow)
- Challenge/negotiate over sockets → both accept → `lockAndStart`
  (`apps/battle-service/src/server.ts`) → both players deposit stake SOL to the
  **escrow wallet** → battle → `OnChainSettlementService.settle`
  (`packages/settlement/src/onchain.ts`) pays winner + 2.5% fee to treasury in
  **ONE atomic transaction** (card transfer rides in the same tx when a card
  was staked). Refunds on timeout/void.
- **Invariant: no silent failures.** Every abort path in `lockAndStart` emits
  `battle:error` to BOTH players and rejects the challenge. This was a prod
  bug (players stuck on "waiting…" forever); `scripts/check-lockandstart-errors.mjs`
  is the regression check. Keep it that way.
- A positive SOL wager REQUIRES the escrow phase — never silently downgrade to
  a free battle when config is missing.

### 4.3 Wonder Trade (random card swap)
`apps/battle-service/src/wonder.ts` + `wonder_trades` table.
Deposit a card cNFT to escrow (server builds unsigned tx, wallet signs) → queue
→ paired with a random other trainer → escrow swaps both cards **in one atomic
tx** (sequential fallback if two Merkle proofs exceed the 1232-byte tx limit).
`wonder:leave` refunds. Socket events are in `packages/core/src/events.ts`.

### 4.4 Vault / escrow wallet
One hot wallet plays both roles (battle escrow + market/Wonder-Trade vault):
`2h1AhzxkQzrtgF17fxQ1tmvZmA5s8bP8HHMENLcrmW42`.
Key source: `ESCROW_SECRET_KEY` env (JSON byte array) in prod, or
`.runtime/escrow-devnet.json` locally. Loaders:
`apps/battle-service/src/settlement.ts` and `apps/web/src/lib/server/vault.ts`.

## 5. Devnet cNFT collection (clone of mainnet Phygitals)

- **Tree** `4r8x1xffx4ZiepZfWHeXa84mVH1TzLBX612GWKNuy8vB` (Bubblegum, depth 14,
  persisted in `.runtime/devnet-tree.json`). Cards are minted **without a
  collection NFT — the tree id IS the collection identity**. It is appended to
  `PHYGITALS_COLLECTION_MINTS` (comma list: mainnet collection mint + tree id).
- Classification: `inSupportedCollection` in `packages/das/src/index.ts` is the
  **single** predicate matching grouping-collection OR `compression.tree` against
  that list. Both `partitionWalletAssets` and `filterSupportedCollections` use
  it. (They diverged once → bought cards showed "UNSUPPORTED COLLECTION". Never
  fork this logic again.)
- **Minting/seeding**: `pnpm exec tsx scripts/devnet-clone-collection.mts
  [--cards N] [--copies M] [--db <pg url>] [--seed-only]` — fetches the mainnet
  roster via DAS, mints copies to the vault reusing the ORIGINAL metadata URIs
  (same art/attributes), upserts one `devnet_market_catalog` listing per card
  (stock = copies, deterministic price 0.02–0.2 SOL). Currently minted: ~365
  cNFTs across 120 distinct cards. Reruns reuse the tree and ADD copies (not
  mint-idempotent — stock gating happens in the DB).
- Wager wins and Wonder Trades move these same cNFTs, so "win the card" is a
  real on-chain transfer end to end.

## 6. Frontend notes

- **Theme**: OVERWORLD 16-bit parchment/pixel theme sitewide. CSS layers in
  `apps/web/src/app/`: `globals.css` → `premium.css` → `pokedex/pokedex.css` →
  `overworld.css` (`.ow` landing) → `theme-global.css` (**loaded last**; global
  token remap + primitive reskin). `/pokedex` has its own `.pdx` namespace.
- **Auth/hydration invariant**: the session token lives in localStorage. It must
  NEVER be read during the first render (SSR mismatch → full-page rehydration).
  `SessionProvider` starts `token = null` and hydrates in an effect; NavBar and
  the battle page gate on a `mounted/hydrated` flag. Keep new auth-gated pages
  on this pattern.
- **Battle lobby** (`components/battle/BattleLobby.tsx`): three modes — Random
  wager match / Challenge a trainer (browsable roster of ALL named trainers +
  VS face-off panel) / Wonder Trade. Opponent search is by username, never raw
  base58 (`/api/users/search`, empty q = roster).
- **Images**: NFT scans are 1–2MB PNGs on `gateway.irys.xyz`. `/api/cardimg`
  proxies, **resizes to 480px webp via sharp** (~15KB, `raw=1` opts out) and
  Redis-caches bodies 21d. `proxiedCardImage()` in `lib/server/tcg.ts` rewrites
  slow-host URLs server-side (market roster + collection assets). Official TCG
  CDNs stay direct. `/api/pokedex` sends `Cache-Control` for browser caching.
- Mobile/Seeker: responsive ≤560px CSS for the lobby; Solana **Mobile Wallet
  Adapter is auto-registered** by wallet-adapter-react on Android — no extra dep.

## 7. Security invariants (do not weaken)

1. **Helius API key is server-only.** The browser wallet talks to the
   same-origin proxy `/api/rpc?cluster=…` (`apps/web/src/app/api/rpc/route.ts`)
   — method-allowlisted + rate-limited. Never put a keyed RPC URL in any
   `NEXT_PUBLIC_*` var.
2. **Secrets history incident**: real `JWT_SECRET`/`LOG_SIGNING_SECRET` values
   were once committed (docs/FINISH-DEPLOY.md) and pushed while the repo was
   public → they are **burned**. Railway runs freshly rotated values; the old
   Vercel/Render deployments still use the burned ones and must be deleted.
   **Never commit secret VALUES anywhere, including docs.** Beware `git add -A`:
   a stray `..env.render.local`-style file dodges `.env*` patterns (gitignore
   now covers `..env*`, `*.env.*.local`, keypairs).
3. JWT is HS256, `{pubkey}` claim; the SAME `JWT_SECRET` must be set on web and
   battle or sockets 401. Wager terms are validated server-side; negotiation
   actions are participant-only; sockets are flood-throttled; rate limiting is
   Redis-backed.
4. The escrow/vault secret key exists only in env / `.runtime/` (gitignored).
   Custodial by design — a trustless Anchor program is the eventual upgrade
   path behind the existing `SettlementProvider` seam.

## 8. Running, checking, operating

**Local (Windows, no Docker):**
```bash
./.runtime/redis/redis-server.exe --port 6379 --appendonly no   # Redis
node scripts/dev-postgres.mjs                                   # embedded PG + schema
pnpm --filter @battler/web dev                                  # web :3000
pnpm --filter @battler/battle-service dev                       # sockets :3001 (tsx watch)
```
Env: root `.env` + `apps/web/.env.local` (Helius URLs, JWT secret, etc. — never
committed). Local dev JWT secret differs from prod.

**Runnable checks (each proves a money/flow invariant):**
- `node scripts/check-devnet-buy.mjs` — LIVE atomic market buy end-to-end
  (funds a fresh wallet FROM THE VAULT — devnet faucet is unreliable — buys the
  cheapest in-stock listing, asserts ONE tx has ≥2 instructions and DAS shows
  the buyer as owner). Env: `WEB_URL`, `JWT_SECRET`.
- `node scripts/check-lockandstart-errors.mjs` — two teamless wallets wager-match;
  both MUST receive a loud `battle:error` (regression for the silent-stall bug).
  Env: `WS_URL`, `JWT_SECRET`.
- `node scripts/check-wonder.mjs` — Wonder Trade rejects non-owned assets loudly.
- `pnpm -r test` + per-package `tsc --noEmit` are green as of this commit.

**Railway env vars (names only — values live in Railway):**
shared: `DATABASE_URL`, `REDIS_URL`, `JWT_SECRET`, `LOG_SIGNING_SECRET`,
`HELIUS_RPC_URL`, `HELIUS_DEVNET_RPC_URL`, `PHYGITALS_COLLECTION_MINTS`,
`TREASURY_WALLET`, `PLATFORM_FEE_BPS`, `DAS_MODE`, `USE_MOCK_DAS=false`,
`WEB_ORIGIN`, `NODE_ENV`. web adds: `RAILWAY_DOCKERFILE_PATH=Dockerfile.web`,
`ESCROW_SECRET_KEY`, `PG_POOL_MAX`, `SIWS_DOMAIN`, `SIWS_URI`,
`BATTLE_WS_PUBLIC_URL`, `NEXT_PUBLIC_API_URL`, `NEXT_PUBLIC_WS_URL`,
`NEXT_PUBLIC_SOLANA_CLUSTER`, `NEXT_PUBLIC_TREASURY_WALLET`. battle adds:
`RAILWAY_DOCKERFILE_PATH=Dockerfile.battle`, `ESCROW_SECRET_KEY`, `FORCE_REDIS=1`.

**Gotchas that already bit us once:**
- pnpm 11 requires Node ≥22 (`node:sqlite`) — keep Dockerfiles on node:22.
- `sendTransaction` on a vault-pre-signed tx: never refresh the blockhash.
- DAS indexing lags transfers by a few seconds — poll (`confirmCnftOwner`)
  before declaring failure.
- Wallet = treasury (the owner's own wallet) is a legitimate state; keep the
  self-purchase guard.
- The battle-service is a SINGLE long-lived instance (in-process pairing locks
  in Wonder Trade note the scale-out path: `FOR UPDATE SKIP LOCKED`).

## 9. Current state & open items

**Working, verified live:** atomic market buys delivering real devnet cNFTs;
collection classification of bought cards; SOL wager flow (deposit → battle →
atomic payout+fee); Wonder Trade wiring; random wager matchmaking; usernames/
friends; mobile layout; image/API performance.

**Open:**
1. Card-stake deposit UX in battles (staker → escrow cNFT before a card wager
   locks) — server side exists; the client prompt isn't wired (task #23).
2. Owner must delete legacy Vercel + Render + Neon (burned secrets).
3. Old accounts (usernames/teams) from the Neon era weren't migrated — users
   re-create them on the Railway site.
4. Mint more roster if wanted: rerun the clone script with `--cards 500`.

**House rules for future changes:**
- Money paths: atomic where possible, loud on every failure, never fall back
  to a fake/off-chain grant, never take payment you can't deliver against.
- One predicate per concept (see `inSupportedCollection`) — don't fork checks.
- Verify with the runnable checks above after touching battle/market/escrow.
