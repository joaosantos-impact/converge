'use client';

import { useMemo } from 'react';
import Link from 'next/link';
import { LayoutGroup, motion } from 'framer-motion';
import { Skeleton } from '@/components/ui/skeleton';
import { formatValue, STATUS_LABEL, useMetricPreviews, useMetricsCatalog, type CatalogItem, type MetricPreview, type MetricSummary } from '@/lib/metrics';
import { usePrefetchOnIntent } from '@/lib/prefetch';
import { useHydrated } from '@/lib/use-hydrated';
import { MetricThumb } from './MetricThumb';

export const CARD_GRID = 'grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5';

/**
 * The live catalog and every metric's preview, keyed by slug. The catalog is read only
 * once hydrated: another component (the command menu) may have fetched it already, and
 * the first client render must match the server's.
 */
export function useMetricsData() {
  const hydrated = useHydrated();
  const catalog = useMetricsCatalog();
  const previews = useMetricPreviews();
  const live = hydrated ? catalog.data : undefined;
  const liveBySlug = useMemo(() => new Map((live ?? []).map((m) => [m.slug, m])), [live]);
  const previewBySlug = useMemo(() => new Map((previews.data ?? []).map((p) => [p.slug, p])), [previews.data]);
  return {
    live,
    liveBySlug,
    previewBySlug,
    loading: !hydrated || catalog.isLoading,
    previewsLoading: previews.isLoading,
    error: hydrated ? catalog.error : null,
  };
}

export function MetricCardGrid({ items, data }: { items: CatalogItem[]; data: ReturnType<typeof useMetricsData> }) {
  const intent = usePrefetchOnIntent();
  return (
    <ul className={CARD_GRID}>
      {items.map((c) => (
        <li key={c.slug}>
          <MetricCard item={c} live={data.liveBySlug.get(c.slug)} preview={data.previewBySlug.get(c.slug)} loading={data.previewsLoading} intent={intent} />
        </li>
      ))}
    </ul>
  );
}

function MetricCard({ item, live, preview, loading, intent }: {
  item: CatalogItem;
  live: MetricSummary | undefined;
  preview: MetricPreview | undefined;
  loading: boolean;
  intent: ReturnType<typeof usePrefetchOnIntent>;
}) {
  if (!live) {
    return (
      <div className="flex h-full min-h-[104px] flex-col justify-between rounded-md border border-dashed border-border p-3 text-muted-foreground/70">
        <span className="line-clamp-2 text-[13px] leading-snug">{item.title}</span>
        <span className="text-[11px]">{STATUS_LABEL[item.status]}</span>
      </div>
    );
  }
  const href = `/dashboard/metrics/${item.slug}`;
  const h = preview?.headline;
  return (
    <Link href={href} {...intent(href)} className="group flex h-full min-h-[104px] flex-col gap-2 rounded-md border border-border bg-card p-3 transition-colors hover:border-foreground/25 hover:bg-accent/40">
      <div className="flex items-start justify-between gap-3">
        <span className="line-clamp-2 text-[13px] leading-snug">{live.title}</span>
        {h && (
          <span className="shrink-0 text-[13px] font-medium tabular-nums" title={h.label}>
            {formatValue(h.value, h.format, ['usd', 'compact'].includes(h.format))}
          </span>
        )}
      </div>
      {loading ? <Skeleton className="mt-auto h-12 w-full" /> : <MetricThumb preview={preview} className="mt-auto h-12 w-full" />}
    </Link>
  );
}

export function MetricCardsSkeleton({ count = 12 }: { count?: number }) {
  return (
    <div className={CARD_GRID} aria-busy="true" aria-label="A carregar métricas">
      {Array.from({ length: count }, (_, i) => (
        <Skeleton key={i} className="h-[104px] rounded-md" />
      ))}
    </div>
  );
}

/** A row of tabs with a sliding pill (a spring: a click mid-slide redirects it from where it is). */
export function TabRow({ tabs, current, onChange, id }: { tabs: { id: string; label: string; count?: number }[]; current: string | null; onChange: (id: string) => void; id: string }) {
  return (
    <LayoutGroup id={id}>
      <div className="flex flex-wrap gap-1 border-b border-border pb-2" role="tablist">
        {tabs.map((t) => {
          const on = t.id === current;
          return (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={on}
              onClick={() => onChange(t.id)}
              className={`relative rounded-sm px-2.5 py-1 text-xs transition-colors ${on ? 'font-medium text-foreground' : 'text-muted-foreground hover:bg-accent hover:text-foreground'}`}
            >
              {on && <motion.span layoutId={`${id}-pill`} className="absolute inset-0 rounded-sm bg-foreground/[0.08]" transition={{ type: 'spring', stiffness: 500, damping: 40 }} />}
              <span className="relative">
                {t.label}
                {t.count !== undefined && <span className="ml-1 text-muted-foreground">{t.count}</span>}
              </span>
            </button>
          );
        })}
      </div>
    </LayoutGroup>
  );
}

/** "Só as disponíveis": hide the metrics not built yet. */
export function OnlyLiveToggle({ value, onChange }: { value: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex shrink-0 items-center gap-2 text-xs text-muted-foreground">
      <input type="checkbox" checked={value} onChange={(e) => onChange(e.target.checked)} className="accent-primary" />
      Só as disponíveis
    </label>
  );
}
