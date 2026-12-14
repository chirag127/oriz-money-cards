import type { ComponentProps } from 'react';
import { withBase } from '@/lib/site';

type LinkProps = Omit<ComponentProps<'a'>, 'href'> & { readonly href: string };

/** Plain anchor that adds the /money/cards base path to in-site links. */
export default function Link({ href, ...props }: LinkProps) {
  return <a href={withBase(href)} {...props} />;
}
