import { notFound } from 'next/navigation';
import { MechanicPage } from '@/components/launch/MechanicPage';
import { MECHANIC_ROUTES } from '@/lib/launch/routes';
import '../../launch/launch.css';

/**
 * /launch-lab/<slug> — one full page per mechanic. Slugs come from MECHANIC_ROUTES
 * (data-only, safe on the server). Unknown slugs 404. Demo components load
 * only inside the client MechanicPage.
 */
export function generateStaticParams() {
  return MECHANIC_ROUTES.map((r) => ({ mechanic: r.slug }));
}

export default async function MechanicRoutePage({ params }: { params: Promise<{ mechanic: string }> }) {
  const { mechanic } = await params;
  if (!MECHANIC_ROUTES.some((r) => r.slug === mechanic)) notFound();
  return <MechanicPage slug={mechanic} />;
}
