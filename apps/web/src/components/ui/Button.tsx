import type { ButtonHTMLAttributes, AnchorHTMLAttributes } from 'react';
import Link from 'next/link';

type Variant = 'accent' | 'secondary' | 'ghost' | 'danger';
type Size = 'sm' | 'md' | 'xl';

type BaseProps = {
  variant?: Variant;
  size?: Size;
  block?: boolean;
  className?: string;
};

type BtnProps = BaseProps & ButtonHTMLAttributes<HTMLButtonElement> & { href?: undefined };
type LinkProps = BaseProps & Omit<AnchorHTMLAttributes<HTMLAnchorElement>, 'href'> & { href: string };

const classes = ({ variant = 'accent', size = 'md', block, className }: BaseProps) =>
  ['btn', variant, size !== 'md' && size, block && 'block', className].filter(Boolean).join(' ');

export function Button(props: BtnProps | LinkProps) {
  if ('href' in props && props.href) {
    const { href, variant, size, block, className, children, ...rest } = props;
    return (
      <Link href={href} className={classes({ variant, size, block, className })} {...rest}>
        {children}
      </Link>
    );
  }

  const { variant, size, block, className, children, ...rest } = props as BtnProps;
  return (
    <button className={classes({ variant, size, block, className })} {...rest}>
      {children}
    </button>
  );
}
