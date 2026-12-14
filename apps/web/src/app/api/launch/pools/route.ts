import { NextResponse, type NextRequest } from 'next/server';
import { Connection, PublicKey } from '@solana/web3.js';
import { loadServerConfig } from '@battler/server-kit';
import { enforceRateLimit } from '@/lib/server/ratelimit';
import { getDbcClient, getQuoteMint } from '@/lib/meteora/dbc';
import { HIDDEN_MINTS } from '@/lib/launch/padStore';
import type { PoolSummary } from '@/components/launch/PoolCard';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const PUBLIC_FALLBACK: Record<'mainnet' | 'devnet', string> = {
  mainnet: 'https://api.mainnet-beta.solana.com',
  devnet: 'https://api.devnet.solana.com',
};

/**
 * GET /api/launch/pools?cluster= — list SV151-quoted DBC virtual pools. Reads
 * all virtual pools via the DBC SDK and filters by quote mint == SV151 (or the
 * devnet substitute). Best-effort: returns an empty list on devnet / when no
 * SV151 pools exist yet.
 */
export async function GET(req: NextRequest) {
  const limited = await enforceRateLimit(req, 'launch-pools', 20, 60_000);
  if (limited) return limited;

  const clusterRaw = req.nextUrl.searchParams.get('cluster') === 'devnet' ? 'devnet' : 'mainnet';
  const cluster = clusterRaw === 'devnet' ? 'devnet' : 'mainnet-beta';
  const cfg = loadServerConfig();
  const rpc =
    (clusterRaw === 'devnet' ? cfg.heliusDevnetRpcUrl : cfg.heliusRpcUrl) || PUBLIC_FALLBACK[clusterRaw];
  const connection = new Connection(rpc, 'confirmed');
  const client = getDbcClient(connection);
  const quoteMint = getQuoteMint(cluster);

  try {
    const pools = await client.state.getPools();
    const summaries: PoolSummary[] = [];
    for (const p of pools) {
      const acct = p as unknown as {
        publicKey?: PublicKey;
        account?: {
          quoteMint?: PublicKey;
          baseMint?: PublicKey;
          config?: PublicKey;
          name?: string;
          symbol?: string;
          quoteReserve?: { toString(): string };
          migrationQuoteThreshold?: { toString(): string };
          poolCompleted?: boolean;
          uri?: string;
        };
      };
      const a = acct.account;
      const qm = a?.quoteMint;
      if (!qm) continue;
      if (qm.toString() !== quoteMint.toString()) continue;
      if (HIDDEN_MINTS.has(a?.baseMint?.toString() ?? '')) continue;
      summaries.push({
        baseMint: a?.baseMint?.toString() ?? '',
        config: a?.config?.toString() ?? '',
        pool: (acct.publicKey ?? a?.baseMint ?? PublicKey.default).toString(),
        name: a?.name ?? '',
        symbol: a?.symbol ?? '',
        quoteReserve: a?.quoteReserve ? a.quoteReserve.toString() : null,
        migrationQuoteThreshold: a?.migrationQuoteThreshold ? a.migrationQuoteThreshold.toString() : null,
        migrated: Boolean(a?.poolCompleted),
        uri: a?.uri,
      });
      if (summaries.length >= 50) break;
    }
    return NextResponse.json({ pools: summaries });
  } catch (e) {
    return NextResponse.json(
      { pools: [], error: e instanceof Error ? e.message : 'failed to read pools' },
      { status: 200 },
    );
  }
}
