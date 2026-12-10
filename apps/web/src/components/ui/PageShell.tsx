import type { ReactNode } from 'react';
import { PageTransition } from '@/components/motion';

export function PageShell({ children, fullWidth = false }: { children: ReactNode; fullWidth?: boolean }) {
  return (
    <div className={`fx-content page-shell ${fullWidth ? 'page-shell-full' : ''}`}>
      <PageTransition>{children}</PageTransition>
    </div>
  );
}
