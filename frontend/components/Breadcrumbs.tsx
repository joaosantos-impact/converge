'use client';

import { usePathname } from 'next/navigation';
import Link from 'next/link';
import { Fragment, useMemo } from 'react';
import { useMetricsCatalog } from '@/lib/metrics';
import { useCoinName } from '@/lib/coins';
import { groupBySlug, groupHref, groupOfMetric } from '@/lib/metric-groups';

// ── Map each route segment to its label ──
const ROUTE_LABELS: Record<string, string> = {
  portfolio: 'Portfolio',
  integrations: 'Exchanges',
  settings: 'Definições',
  add: 'Adicionar',
  risk: 'Risco crypto',
  recession: 'Risco de recessão',
  liquidity: 'Liquidez',
  historico: 'Histórico',
  metrics: 'Métricas',
  moedas: 'Moedas',
};

// ── Map each first-level route to its sidebar section ──
// Mirrors the sidebar groups from AppSidebar.tsx
const SECTION_MAP: Record<string, { label: string }> = {
  portfolio:     { label: 'Principal' },
  integrations:  { label: 'Principal' },
  settings:      { label: 'Conta' },
  risk:          { label: 'Mercado' },
  recession:     { label: 'Mercado' },
  liquidity:     { label: 'Mercado' },
  metrics:       { label: 'Mercado' },
  moedas:        { label: 'Mercado' },
};

function ChevronIcon() {
  return (
    <svg className="w-3 h-3 text-muted-foreground/40 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <path d="M9 18l6-6-6-6" />
    </svg>
  );
}

export function Breadcrumbs() {
  const pathname = usePathname();
  // A metric page's last segment is its slug: show the metric's own (Portuguese) title instead.
  const { data: metrics } = useMetricsCatalog();
  const metricTitles = useMemo(() => new Map((metrics ?? []).map((m) => [m.slug, m.title])), [metrics]);
  // A coin page's last segment is the coin id: show its name.
  const coinId = /^\/dashboard\/moedas\/([^/]+)$/.exec(pathname)?.[1] ?? null;
  const coinName = useCoinName(coinId);

  const crumbs = useMemo(() => {
    const parts = pathname.split('/').filter(Boolean);
    // Only render inside /dashboard/* (but not on /dashboard itself)
    if (parts[0] !== 'dashboard' || parts.length < 2) return null;

    const firstSegment = parts[1]; // e.g. "portfolio", "dca", "feed"
    const section = SECTION_MAP[firstSegment];

    // Build the crumb trail
    const items: Array<{ label: string; href: string; isLast: boolean }> = [];

    // Start with the section name (non-linkable — it's just a category)
    const sectionLabel = section?.label || 'Principal';

    // Metric pages: Métricas › group › metric (the "grupo" segment is only a route prefix).
    if (firstSegment === 'metrics' && parts.length > 2) {
      const group = parts[2] === 'grupo' ? groupBySlug(parts[3] ?? '') : groupOfMetric(parts[2]);
      items.push({ label: 'Métricas', href: '/dashboard/metrics', isLast: false });
      if (group) items.push({ label: group.label, href: groupHref(group), isLast: parts[2] === 'grupo' });
      if (parts[2] !== 'grupo') items.push({ label: metricTitles.get(parts[2]) ?? decodeURIComponent(parts[2]), href: pathname, isLast: true });
      return { sectionLabel, items };
    }

    // Add each route segment after "dashboard"
    for (let i = 1; i < parts.length; i++) {
      const segment = parts[i];
      const href = '/' + parts.slice(0, i + 1).join('/');
      const pretty = decodeURIComponent(segment).replace(/-/g, ' ');
      const label = (segment === coinId && coinName) || ROUTE_LABELS[segment] || pretty.charAt(0).toUpperCase() + pretty.slice(1);
      items.push({ label, href, isLast: i === parts.length - 1 });
    }

    return { sectionLabel, items };
  }, [pathname, metricTitles, coinId, coinName]);

  if (!crumbs) return null;

  return (
    <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-1.5 overflow-hidden whitespace-nowrap text-xs text-muted-foreground">
      {/* Section label — not a link, just context */}
      <span className="text-muted-foreground/60">{crumbs.sectionLabel}</span>

      {crumbs.items.map((crumb) => (
        <Fragment key={crumb.href}>
          <ChevronIcon />
          {crumb.isLast ? (
            // The page's own title: pages don't repeat it in their body.
            <h1 className="truncate text-sm font-medium text-foreground">{crumb.label}</h1>
          ) : (
            <Link
              href={crumb.href}
              className="hover:text-foreground transition-colors"
            >
              {crumb.label}
            </Link>
          )}
        </Fragment>
      ))}
    </nav>
  );
}
