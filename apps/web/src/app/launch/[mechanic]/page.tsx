import { notFound } from 'next/navigation';
import { MechanicPage } from '@/components/launch/MechanicPage';
import { MECHANIC_ROUTES } from '@/lib/launch/registry';
import '../launch.css';

/**
 * /launch/<slug> — one full page per mechanic. Slugs come from MECHANIC_ROUTES;
 * unknown slugs 404. No selector, no in-page switching.
 *
 * Pass only the slug into the client page so Demo functions are never
 * serialized across the server/client boundary.
 */
export function generateStaticParams() {
  return MECHANIC_ROUTES.map((r) => ({ mechanic: r.slug }));
}

export default function MechanicRoutePage({ params }: { params: { mechanic: string } }) {
  if (!MECHANIC_ROUTES.some((r) => r.slug === params.mechanic)) notFound();
  return <MechanicPage slug={params.mechanic} />;
}
