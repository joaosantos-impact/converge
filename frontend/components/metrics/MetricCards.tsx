'use client';

import { useMemo } from 'react';
import Link from 'next/link';
import { LayoutGroup, motion } from 'framer-motion';
import { Skeleton } from '@/components/ui/skeleton';
import { formatDay, formatValue, STATUS_LABEL, useMetricPreviews, useMetricsCatalog, type CatalogItem, type MetricPreview, type MetricSummary, type ValueFormat } from '@/lib/metrics';
import { valueInEur } from '@/lib/fx';
import { useEuro } from '@/hooks/use-euro';
import { usePrefetchOnIntent } from '@/lib/prefetch';
import { useHydrated } from '@/lib/use-hydrated';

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

type MetricsData = ReturnType<typeof useMetricsData>;

/** "6 dez." this year, "dez. 2024" before: short enough for a table column. */
function shortDay(day: number): string {
  const month = formatDay(day, { month: 'short' }).replace('.', '');
  const year = formatDay(day, { year: 'numeric' });
  return year === String(new Date().getUTCFullYear()) ? `${formatDay(day, { day: 'numeric' })} ${month}` : `${month} ${year}`;
}

const ROW = 'grid grid-cols-[minmax(0,1fr)_auto_4.25rem] items-center gap-3 px-3';

/**
 * Metrics as a table: name, latest value and how recent the data is. With `onSelect`
 * a row picks the chart shown beside the table; without it a row opens the metric.
 */
export function MetricTable({ items, data, selected, onSelect, className = '' }: {
  items: CatalogItem[];
  data: MetricsData;
  selected?: string | null;
  onSelect?: (slug: string) => void;
  className?: string;
}) {
  const intent = usePrefetchOnIntent();
  return (
    <div className={`rounded-md border border-border bg-card ${className}`}>
      <div className={`${ROW} sticky top-0 z-10 h-8 rounded-t-md border-b border-border bg-card text-[11px] font-medium text-muted-foreground`}>
        <span>Métrica</span>
        <span className="text-right">Último valor</span>
        <span className="text-right">Dados até</span>
      </div>
      <ul className="divide-y divide-border">
        {items.map((c) => (
          <li key={c.slug}>
            <MetricRow item={c} live={data.liveBySlug.get(c.slug)} preview={data.previewBySlug.get(c.slug)} loading={data.previewsLoading} selected={selected === c.slug} onSelect={onSelect} intent={intent} />
          </li>
        ))}
      </ul>
    </div>
  );
}

function MetricRow({ item, live, preview, loading, selected, onSelect, intent }: {
  item: CatalogItem;
  live: MetricSummary | undefined;
  preview: MetricPreview | undefined;
  loading: boolean;
  selected: boolean;
  onSelect?: (slug: string) => void;
  intent: ReturnType<typeof usePrefetchOnIntent>;
}) {
  if (!live) {
    return (
      <div className={`${ROW} min-h-10 py-2 text-[13px] text-muted-foreground/70`}>
        <span className="truncate">{item.title}</span>
        <span className="col-span-2 text-right text-[11px]">{STATUS_LABEL[item.status]}</span>
      </div>
    );
  }
  const href = `/dashboard/metrics/${item.slug}`;
  const h = preview?.headline;
  const cells = (
    <>
      <span className={`truncate ${selected ? 'font-medium text-foreground' : ''}`} title={live.title}>{live.title}</span>
      <span className="text-right font-medium tabular-nums" title={h?.label}>
        {loading ? <Skeleton className="ml-auto h-3 w-12" /> : h ? <Headline value={h.value} format={h.format} /> : '—'}
      </span>
      <span className="text-right text-xs tabular-nums text-muted-foreground">{preview?.asOf ? shortDay(preview.asOf) : ''}</span>
    </>
  );
  const cls = `${ROW} relative min-h-10 w-full py-2 text-left text-[13px] transition-colors ${selected ? 'bg-accent' : 'hover:bg-accent/50'}`;
  if (onSelect) {
    return (
      <button type="button" data-slug={item.slug} aria-current={selected || undefined} onClick={() => onSelect(item.slug)} {...intent(href)} className={cls}>
        {selected && <span className="absolute inset-y-1.5 left-0 w-0.5 rounded-full bg-foreground" aria-hidden />}
        {cells}
      </button>
    );
  }
  return (
    <Link href={href} {...intent(href)} className={cls}>
      {cells}
    </Link>
  );
}

export function MetricTableSkeleton({ rows = 10 }: { rows?: number }) {
  return (
    <div className="divide-y divide-border rounded-md border border-border bg-card" aria-busy="true" aria-label="A carregar métricas">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className={`${ROW} h-10`}>
          <Skeleton className="h-3 w-3/4" />
          <Skeleton className="h-3 w-12" />
          <Skeleton className="ml-auto h-3 w-10" />
        </div>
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

/** The latest value, in euros when the reader chose euros. */
function Headline({ value, format }: { value: number | null; format: ValueFormat }) {
  const fx = useEuro();
  const v = fx ? valueInEur(value, format, fx) : { value, format };
  return <>{formatValue(v.value, v.format, ['usd', 'eur', 'compact'].includes(v.format))}</>;
}
