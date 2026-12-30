import type { ReactNode } from 'react';
import { Pokeball } from '@/components/Pokeball';

export function EmptyState({ title, description, actions }: { title: string; description?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="empty-state">
      <Pokeball size={72} className="is-off" />
      <h3>{title}</h3>
      {description && <p>{description}</p>}
      {actions && <div className="empty-state-actions">{actions}</div>}
    </div>
  );
}
