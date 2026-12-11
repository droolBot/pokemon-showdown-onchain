import Link from 'next/link';
import type { ComponentProps, ReactElement, ReactNode } from 'react';
import {
  BookOpen, ChartLine, CircleCheck, Info as InfoIcon, Layers, Lightbulb, OctagonAlert, Play, Repeat, Rocket,
  Scale, ShieldCheck, Store, Swords, Tag, TriangleAlert, UserPlus, Users, Vault, type LucideIcon,
} from 'lucide-react';

/** The docs' MDX building blocks (same names as the components the pages were written with). */

const ICONS: Record<string, LucideIcon> = {
  'book-open': BookOpen, 'chart-line': ChartLine, layers: Layers, play: Play, repeat: Repeat, rocket: Rocket,
  scale: Scale, 'shield-check': ShieldCheck, store: Store, swords: Swords, tag: Tag, 'user-plus': UserPlus,
  users: Users, vault: Vault,
};

const text = (n: ReactNode): string =>
  typeof n === 'string' || typeof n === 'number'
    ? String(n)
    : Array.isArray(n)
      ? n.map(text).join('')
      : n && typeof n === 'object' && 'props' in n
        ? text((n as ReactElement<{ children?: ReactNode }>).props.children)
        : '';
/** "POST /api/auth/verify" → "post-api-auth-verify" (anchor links in the pages rely on this). */
const slug = (n: ReactNode) => text(n).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

const heading = (Tag: 'h2' | 'h3') =>
  function Heading({ children }: { children?: ReactNode }) {
    const id = slug(children);
    return (
      <Tag id={id}>
        <a href={`#${id}`} className="dx-anchor">{children}</a>
      </Tag>
    );
  };

function A({ href = '', children, ...rest }: ComponentProps<'a'>) {
  if (href.startsWith('/') || href.startsWith('#')) return <Link href={href} {...rest}>{children}</Link>;
  return <a href={href} target="_blank" rel="noopener noreferrer" {...rest}>{children}</a>;
}

function Pre({ children, ...rest }: ComponentProps<'pre'>) {
  const title = (children as ReactElement<{ 'data-title'?: string }> | undefined)?.props?.['data-title'];
  return (
    <figure className="dx-code">
      {title && <figcaption>{title}</figcaption>}
      <pre {...rest}>{children}</pre>
    </figure>
  );
}

const callout = (kind: string, Icon: LucideIcon) =>
  function Callout({ children }: { children?: ReactNode }) {
    return (
      <aside className={`dx-callout is-${kind}`}>
        <Icon size={18} aria-hidden />
        <div>{children}</div>
      </aside>
    );
  };

export const docsComponents = {
  h2: heading('h2'),
  h3: heading('h3'),
  a: A,
  pre: Pre,
  table: (p: ComponentProps<'table'>) => <div className="dx-table"><table {...p} /></div>,
  Lead: ({ children }: { children?: ReactNode }) => <p className="dx-lead">{children}</p>,
  Note: callout('note', InfoIcon),
  Info: callout('info', InfoIcon),
  Tip: callout('tip', Lightbulb),
  Warning: callout('warning', TriangleAlert),
  Danger: callout('danger', OctagonAlert),
  Check: callout('check', CircleCheck),
  Steps: ({ children }: { children?: ReactNode }) => <ol className="dx-steps">{children}</ol>,
  Step: ({ title, children }: { title: string; children?: ReactNode }) => (
    <li>
      <p className="dx-step-title">{title}</p>
      {children}
    </li>
  ),
  Columns: ({ cols = 2, children }: { cols?: number; children?: ReactNode }) => (
    <div className="dx-cols" style={{ '--cols': cols } as React.CSSProperties}>{children}</div>
  ),
  Card: ({ title, icon, href, children }: { title: string; icon?: string; href: string; children?: ReactNode }) => {
    const Icon = icon ? ICONS[icon] : undefined;
    return (
      <Link href={href} className="dx-card">
        {Icon && <Icon size={20} aria-hidden />}
        <strong>{title}</strong>
        <span>{children}</span>
      </Link>
    );
  },
  AccordionGroup: ({ children }: { children?: ReactNode }) => <div className="dx-accordions">{children}</div>,
  Accordion: ({ title, children }: { title: string; children?: ReactNode }) => (
    <details className="dx-accordion">
      <summary>{title}</summary>
      <div>{children}</div>
    </details>
  ),
};
