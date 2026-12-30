import type { HTMLAttributes } from 'react';

type Variant = 'default' | 'accent' | 'good' | 'muted';

export function Badge({
  children,
  variant = 'default',
  className = '',
  ...props
}: HTMLAttributes<HTMLSpanElement> & { variant?: Variant }) {
  const cls = ['badge', variant !== 'default' ? variant : '', className].filter(Boolean).join(' ');
  return (
    <span className={cls} {...props}>
      {children}
    </span>
  );
}

export function Pill({ children, className = '', ...props }: HTMLAttributes<HTMLSpanElement>) {
  return <span className={`pill ${className}`.trim()} {...props}>{children}</span>;
}
