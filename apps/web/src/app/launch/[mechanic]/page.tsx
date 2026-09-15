'use client';

import { notFound } from 'next/navigation';
import { MechanicPage } from '@/components/launch/MechanicPage';
import { getMechanicBySlug } from '@/lib/launch/registry';
import '../launch.css';

/**
 * /launch/<slug> — one full page per mechanic. Each mechanic is independently
 * reachable and demoable; the slug maps to a mechanic in the registry. No
 * selector, no in-page switching.
 */
export default function MechanicRoutePage({ params }: { params: { mechanic: string } }) {
  const mechanic = getMechanicBySlug(params.mechanic);
  if (!mechanic) notFound();
  return <MechanicPage mechanic={mechanic!} slug={params.mechanic} />;
}
