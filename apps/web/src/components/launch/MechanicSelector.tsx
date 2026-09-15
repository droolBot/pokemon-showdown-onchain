'use client';

import { motion, AnimatePresence } from 'framer-motion';
import { MECHANICS, type MechanicModule, type MechanicCategory, type MechanicDemoProps } from '@/lib/launch/registry';

const CATEGORY_LABEL: Record<MechanicCategory, string> = {
  gacha: 'Gacha rewards',
  graduation: 'Graduation',
  gate: 'Gating',
  paired: 'Paired',
  raffle: 'Raffle',
};

/**
 * Switchable mechanic selector — tabs across the 10 card-NFT mechanics. Each
 * is independently demoable; selecting one renders its `Demo` below. The wallet
 * demo props (publicKey / sendTransaction / cluster) are owned by the page and
 * passed through so every mechanic can actually transact.
 */
export function MechanicSelector({
  selectedId,
  onSelect,
  demoProps,
}: {
  selectedId: string;
  onSelect: (id: string) => void;
  demoProps: MechanicDemoProps;
}) {
  const selected: MechanicModule = MECHANICS.find((m) => m.meta.id === selectedId) ?? MECHANICS[0]!;
  const Demo = selected.Demo;

  return (
    <section id="mechanics" className="ow-sec">
      <div className="ow-sec-head">
        <span className="ow-sec-kicker">■ MECHANICS</span>
        <h2 className="ow-h2">10 card-NFT mechanics</h2>
        <span className="ow-rule" />
      </div>

      <div className="ow-mech-tabs">
        {MECHANICS.map((m, i) => (
          <button
            key={m.meta.id}
            className={`ow-mech-tab ${selectedId === m.meta.id ? 'active' : ''}`}
            onClick={() => onSelect(m.meta.id)}
            title={m.meta.description}
          >
            <span className="ow-mech-tab-n">{String(i + 1).padStart(2, '0')}</span>
            <span className="ow-mech-tab-name">{m.meta.name}</span>
            <span className="ow-mech-tab-cat">{CATEGORY_LABEL[m.meta.category]}</span>
          </button>
        ))}
      </div>

      <div className="ow-mech-stage">
        <AnimatePresence mode="wait">
          <motion.div
            key={selected.meta.id}
            initial={{ opacity: 0, x: 16 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -16 }}
            transition={{ duration: 0.18 }}
          >
            <Demo {...demoProps} />
          </motion.div>
        </AnimatePresence>
      </div>
    </section>
  );
}
