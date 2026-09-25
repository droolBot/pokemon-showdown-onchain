import { NextResponse, type NextRequest } from 'next/server';
import { enforceRateLimit } from '@/lib/server/ratelimit';
import { buildLaunchCurve, type BuildLaunchCurveInput } from '@/lib/meteora/curve';
import { payloadHasSecret } from '@/lib/launch/guard';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * POST /api/launch/create — metadata upload + dry-run curve simulation.
 *
 * Body: `{ name, symbol, description, image, attributes[], curve: BuildLaunchCurveInput }`.
 *
 * Metadata upload: in production this uploads the JSON to Arweave/Irys and
 * returns a permanent `uri`. Here (no upload key configured) it returns a
 * deterministic `data:` URI so the launchpad is fully demoable without external
 * storage. The dry-run returns the derived `sqrtStartPrice` and
 * `migrationQuoteThreshold` so the UI can preview the curve before the user
 * signs the on-chain `createPool` tx against the shared PoolConfig.
 */
export async function POST(req: NextRequest) {
  const limited = await enforceRateLimit(req, 'launch-create', 10, 60_000);
  if (limited) return limited;

  let body: {
    name?: string;
    symbol?: string;
    description?: string;
    image?: string;
    attributes?: { trait_type: string; value: string | number }[];
    curve?: BuildLaunchCurveInput;
  };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: 'invalid JSON' }, { status: 400 });
  }
  if (payloadHasSecret(body)) {
    return NextResponse.json({ error: 'mint secrets are not accepted' }, { status: 400 });
  }
  if (!body.name || !body.symbol) {
    return NextResponse.json({ error: 'name and symbol required' }, { status: 400 });
  }

  const metadata = {
    name: body.name,
    symbol: body.symbol,
    description: body.description ?? '',
    image: body.image ?? '',
    attributes: body.attributes ?? [],
  };

  // No external storage configured → return a self-contained data URI.
  const uri = `data:application/json,${encodeURIComponent(JSON.stringify(metadata))}`;

  let simulation: Record<string, unknown> | null = null;
  if (body.curve) {
    try {
      const cfg = buildLaunchCurve(body.curve);
      simulation = {
        sqrtStartPrice: cfg.sqrtStartPrice.toString(),
        migrationQuoteThreshold: cfg.migrationQuoteThreshold.toString(),
        tokenType: cfg.tokenType,
        tokenDecimal: cfg.tokenDecimal,
        migrationOption: cfg.migrationOption,
        collectFeeMode: cfg.collectFeeMode,
      };
    } catch (e) {
      simulation = { error: e instanceof Error ? e.message : 'curve simulation failed' };
    }
  }

  return NextResponse.json({ uri, metadata, simulation });
}
