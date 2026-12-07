'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { motion } from 'framer-motion';
import { usePrefetchOnIntent } from '@/lib/prefetch';

/** Tabs that are pages: one section of a dashboard per page, so none has to scroll. */
export function SubNav({ items }: { items: { href: string; label: string }[] }) {
  const pathname = usePathname();
  const intent = usePrefetchOnIntent();
  return (
    <nav className="flex items-center gap-1 border-b border-border" aria-label="Secções">
      {items.map((it) => {
        const on = pathname === it.href;
        return (
          <Link
            key={it.href}
            href={it.href}
            {...intent(it.href)}
            aria-current={on ? 'page' : undefined}
            className={`relative -mb-px px-3 py-2 text-sm transition-colors ${on ? 'font-medium text-foreground' : 'text-muted-foreground hover:text-foreground'}`}
          >
            {it.label}
            {/* The underline slides between tabs on a spring, so it can be redirected mid-way. */}
            {on && <motion.span layoutId="sub-nav-underline" className="absolute inset-x-0 -bottom-px h-0.5 bg-foreground" transition={{ type: 'spring', stiffness: 500, damping: 40 }} />}
          </Link>
        );
      })}
    </nav>
  );
}
