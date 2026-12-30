import type { HTMLAttributes } from 'react';

export function Panel({
  children,
  pad = 'md',
  className = '',
  ...props
}: HTMLAttributes<HTMLDivElement> & {
  pad?: 'md' | 'lg';
}) {
  return (
    <div className={['panel', pad === 'lg' && 'pad-lg', className].filter(Boolean).join(' ')} {...props}>
      {children}
    </div>
  );
}
