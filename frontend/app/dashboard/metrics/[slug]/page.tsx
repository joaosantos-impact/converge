'use client';

import { Suspense } from 'react';
import Link from 'next/link';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { Skeleton } from '@/components/ui/skeleton';
import { ChartSkeleton } from '@/components/skeletons';
import { ChartView, StatTiles } from '@/components/metrics/MetricView';
import { PageInfo } from '@/components/layout/page-info';
import { InfoNote } from '@/components/ui/info-tip';
import { STATUS_LABEL, useMetric, useMetricsCatalog, type CatalogItem, type MetricResult } from '@/lib/metrics';
import catalogJson from '@/lib/metric-catalog.json';

const CATALOG = catalogJson as CatalogItem[];

function MetricDetail() {
  const { slug } = useParams<{ slug: string }>();
  const search = useSearchParams();
  const router = useRouter();
  const asset = search.get('asset');
  const { data: live } = useMetricsCatalog();
  const isLive = live?.some((m) => m.slug === slug);
  const { data, isLoading, isFetching, error } = useMetric(slug, asset);
  const planned = CATALOG.find((c) => c.slug === slug);

  if (live && !isLive) {
    return (
      <div className="max-w-3xl space-y-2">
        <p className="text-sm text-muted-foreground">{planned ? STATUS_LABEL[planned.status] : 'Esta métrica não existe.'}</p>
        <Link href="/dashboard/metrics" className="text-sm text-primary hover:underline">
          ← Todas as métricas
        </Link>
      </div>
    );
  }

  const setAsset = (a: string) => {
    const sp = new URLSearchParams(search.toString());
    sp.set('asset', a);
    router.replace(`/dashboard/metrics/${slug}?${sp}`, { scroll: false });
  };

  return (
    <div className="flex flex-1 flex-col gap-4">
      {data && (
        <PageInfo>
          <p>{data.description}</p>
          {data.notes?.map((n) => <p key={n}>{n}</p>)}
          <InfoNote>
            {data.category} · {data.subcategory}. Informação de mercado, não aconselhamento financeiro.
          </InfoNote>
        </PageInfo>
      )}

      {data && (data.stats?.length || data.asOf || data.assets.length > 1) ? (
        <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-3">
          <StatTiles stats={data.stats} asOf={data.asOf} />
          {data.assets.length > 1 && <AssetPicker data={data} onChange={setAsset} />}
        </div>
      ) : null}

      {error && <p className="text-sm text-destructive">Não foi possível calcular esta métrica: {(error as Error).message}</p>}

      {isLoading && <ChartSkeleton className="min-h-[420px]" />}

      {data && (
        <div className={`flex min-h-[420px] flex-1 flex-col rounded-md border border-border bg-card p-3 transition-opacity sm:p-4 ${isFetching ? 'opacity-60' : ''}`}>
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

export default function MetricPage() {
  return (
    <Suspense fallback={<Skeleton className="min-h-[480px] w-full flex-1" />}>
      <MetricDetail />
    </Suspense>
  );
}
