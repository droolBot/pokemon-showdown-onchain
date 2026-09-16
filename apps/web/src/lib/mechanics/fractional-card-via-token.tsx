'use client';

import type { MechanicModule, MechanicDemoProps } from '../launch/types.js';
import { FractionalizeFlow } from '../../components/launch/FractionalizeFlow';

/**
 * Fractional card via token — vault a real card, mint fractions, launch vs SV151.
 * Full stepped demo lives in FractionalizeFlow (equal-weight mechanic page).
 */
const meta = {
  id: 'fractional-card-via-token',
  name: 'Fractional card via token',
  description: 'Launching a token = fractionalizing a vaulted real card into an SV151-paired token.',
  category: 'pairing' as const,
  requiresWallet: true,
};

function Demo(_props: MechanicDemoProps) {
  return <FractionalizeFlow embedded />;
}

export const fractionalCardViaToken: MechanicModule = { meta, Demo };
