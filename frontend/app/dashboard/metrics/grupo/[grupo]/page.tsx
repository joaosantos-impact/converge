'use client';

import { Suspense, useMemo, useState } from 'react';
import { notFound, useParams, usePathname, useRouter, useSearchParams } from 'next/navigation';
import { SUBCATEGORY_LABEL } from '@/lib/metrics';
import { CATALOG, groupBySlug, type MetricGroup } from '@/lib/metric-groups';
import { MetricCardGrid, MetricCardsSkeleton, OnlyLiveToggle, TabRow, useMetricsData } from '@/components/metrics/MetricCards';

/** One group of metrics (a sidebar entry): its subcategories as tabs, one at a time. */
export default function MetricGroupPage() {
  const { grupo } = useParams<{ grupo: string }>();
  const group = groupBySlug(grupo);
  if (!group) notFound();
  return (
    <Suspense fallback={<MetricCardsSkeleton />}>
      <GroupBody group={group} />
    </Suspense>
  );
}

/** The open tab lives in the URL (?sub=), so Back from a metric returns to it. */
function useSubParam(): [string | null, (sub: string) => void] {
  const search = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const set = (sub: string) => router.replace(`${pathname}?${new URLSearchParams({ sub })}`, { scroll: false });
  return [search.get('sub'), set];
}

function GroupBody({ group }: { group: MetricGroup }) {
  const data = useMetricsData();
  const [onlyLive, setOnlyLive] = useState(true);
  const [sub, setSub] = useSubParam();

  const subs = useMemo(() => {
    const items = CATALOG.filter((c) => c.category === group.key && (!onlyLive || data.liveBySlug.has(c.slug)));
    return [...new Set(items.map((c) => c.subcategory))].map((s) => ({ id: s, label: SUBCATEGORY_LABEL[s] ?? s, items: items.filter((c) => c.subcategory === s) }));
  }, [group.key, onlyLive, data.liveBySlug]);

  const active = subs.find((s) => s.id === sub) ?? subs[0];

  if (data.error) return <p className="text-sm text-destructive">Não foi possível carregar as métricas: {(data.error as Error).message}</p>;
  return (
    <div className="space-y-4">
      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:items-start sm:gap-4">
        <div className="min-w-0 flex-1">
          {!data.loading && subs.length > 1 && <TabRow id={`metric-subs-${group.slug}`} tabs={subs.map((s) => ({ id: s.id, label: s.label, count: s.items.length }))} current={active?.id ?? null} onChange={setSub} />}
        </div>
        <OnlyLiveToggle value={onlyLive} onChange={setOnlyLive} />
      </div>
      {data.loading ? <MetricCardsSkeleton /> : active ? <MetricCardGrid items={active.items} data={data} /> : <p className="text-sm text-muted-foreground">Ainda não há métricas disponíveis neste grupo.</p>}
    </div>
  );
}
