import type { MDXComponents } from 'mdx/types';
import { docsComponents } from '@/components/docs/mdx';

/** Required by @next/mdx: the components every .mdx page (the docs) can use. */
export function useMDXComponents(components: MDXComponents): MDXComponents {
  return { ...components, ...docsComponents } as MDXComponents;
}
