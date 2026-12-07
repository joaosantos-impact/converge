'use client';

import type { ReactNode } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { ChartSkeleton } from '@/components/skeletons';
import { metricQueries, type MetricResult } from '@/lib/metrics';
import { ChartView, StatTiles } from './MetricView';

/**
 * One metric's stats, asset picker and chart, filling its parent's height.
 * Switching metric keeps the previous chart (dimmed) until the new one arrives,
 * so the panel never collapses into a skeleton between two charts.
 */
export function MetricPanel({ slug, asset, onAssetChange, header }: {
  slug: string;
  asset: string | null;
  onAssetChange: (asset: string) => void;
  /** Drawn above the stats, e.g. the metric's title in the group view. */
  header?: (data: MetricResult | undefined) => ReactNode;
}) {
  const { data, isLoading, isFetching, isPlaceholderData, error } = useQuery({ ...metricQueries.metric(slug, asset), placeholderData: keepPreviousData });
  const stale = isFetching && (isPlaceholderData || data?.slug !== slug);
  const showTop = data && (data.stats?.length || data.asOf || data.assets.length > 1);

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4">
      {header?.(data?.slug === slug ? data : undefined)}
      {showTop ? (
        <div className={`flex flex-wrap items-end justify-between gap-x-8 gap-y-3 transition-opacity ${stale ? 'opacity-50' : ''}`}>
          <StatTiles stats={data.stats} asOf={data.asOf} />
          {data.assets.length > 1 && <AssetPicker data={data} onChange={onAssetChange} />}
        </div>
      ) : null}

      {error && <p className="text-sm text-destructive">Não foi possível calcular esta métrica: {(error as Error).message}</p>}
      {isLoading && !data && <ChartSkeleton className="min-h-[360px]" />}
      {data && (
        <div className={`flex min-h-[360px] flex-1 flex-col rounded-md border border-border bg-card p-3 transition-opacity sm:p-4 ${stale || isFetching ? 'opacity-60' : ''}`}>
          <ChartView chart={data.chart} chartKey={`${data.slug}:${data.asset ?? ''}`} height="fill" />
        </div>
      )}
    </div>
  );
}

function AssetPicker({ data, onChange }: { data: MetricResult; onChange: (asset: string) => void }) {
  return (
    <label className="flex items-center gap-2 text-xs text-muted-foreground">
      {data.assets.every((a) => a.group === 'us-state') ? 'Estado' : 'Ativo'}
      <select value={data.asset ?? ''} onChange={(e) => onChange(e.target.value)} className="h-8 rounded-sm border border-input bg-background px-2 text-sm text-foreground">
        <AssetOptions assets={data.assets} />
      </select>
    </label>
  );
}

const GROUP_LABEL = { crypto: 'Crypto', tradfi: 'TradFi', 'us-state': 'Estados dos EUA' } as const;

/** Assets grouped into Crypto and TradFi when a metric offers both. */
function AssetOptions({ assets }: { assets: MetricResult['assets'] }) {
  const groups = (['crypto', 'tradfi', 'us-state'] as const).map((g) => ({ g, items: assets.filter((a) => (a.group ?? 'crypto') === g) })).filter((x) => x.items.length);
  const options = (items: MetricResult['assets']) => items.map((a) => <option key={a.id} value={a.id}>{a.label}</option>);
  if (groups.length < 2) return <>{options(assets)}</>;
  return (
    <>
      {groups.map(({ g, items }) => (
        <optgroup key={g} label={GROUP_LABEL[g]}>
          {options(items)}
        </optgroup>
      ))}
    </>
  );
}
