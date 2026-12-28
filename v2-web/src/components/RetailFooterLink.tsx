'use client';

import type { ComponentPropsWithoutRef } from 'react';
import { usePathname } from 'next/navigation';

type Props = ComponentPropsWithoutRef<'a'> & { href: string };

export function RetailFooterLink({ href, ...props }: Props) {
  const path = usePathname()?.replace(/\/$/, '');
  const placement = path === '/card-products'
    ? 'footer_card_products'
    : path === '/card-products/gemini-pro-recharge'
      ? 'footer_gemini_pro_recharge'
      : null;

  // Keep unknown routes pooled. Never forward paths, query strings or user input.
  if (!placement) return <a {...props} href={href} />;

  const target = new URL(href);
  target.searchParams.set('utm_content', placement);
  return <a {...props} href={target.toString()} />;
}
