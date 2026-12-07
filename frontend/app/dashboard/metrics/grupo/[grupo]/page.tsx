'use client';

import { Suspense, useMemo, useState, type KeyboardEvent } from 'react';
import Link from 'next/link';
import { notFound, useParams, usePathname, useRouter, useSearchParams } from 'next/navigation';
import { Maximize2 } from 'lucide-react';
import { SUBCATEGORY_LABEL, type CatalogItem, type MetricResult } from '@/lib/metrics';
import { CATALOG, groupBySlug, type MetricGroup } from '@/lib/metric-groups';
import { InfoNote, InfoTip } from '@/components/ui/info-tip';
import { ChartSkeleton } from '@/components/skeletons';
import { MetricPanel } from '@/components/metrics/MetricPanel';
import { MetricTable, MetricTableSkeleton, OnlyLiveToggle, TabRow, useMetricsData } from '@/components/metrics/MetricCards';

/** One group of metrics (a sidebar entry): its subcategories as tabs, a table of metrics and the chart of the one picked. */
export default function MetricGroupPage() {
  const { grupo } = useParams<{ grupo: string }>();
  const group = groupBySlug(grupo);
  if (!group) notFound();
  return (
    <Suspense fallback={<GroupSkeleton />}>
      <GroupBody group={group} />
    </Suspense>
  );
}

/** The open tab (?sub=) and metric (?m=) live in the URL, so Back and shared links keep them. */
function useGroupParams() {
  const search = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const set = (next: { sub?: string; m?: string }) => {
    const sp = new URLSearchParams(search.toString());
    for (const [k, v] of Object.entries(next)) if (v) sp.set(k, v); else sp.delete(k);
    router.replace(`${pathname}?${sp}`, { scroll: false });
  };
  return { sub: search.get('sub'), metric: search.get('m'), set };
}

function GroupBody({ group }: { group: MetricGroup }) {
  const data = useMetricsData();
  const [onlyLive, setOnlyLive] = useState(true);
  const params = useGroupParams();

  const subs = useMemo(() => {
    const items = CATALOG.filter((c) => c.category === group.key && (!onlyLive || data.liveBySlug.has(c.slug)));
    return [...new Set(items.map((c) => c.subcategory))].map((s) => ({ id: s, label: SUBCATEGORY_LABEL[s] ?? s, items: items.filter((c) => c.subcategory === s) }));
  }, [group.key, onlyLive, data.liveBySlug]);

  const active = subs.find((s) => s.id === params.sub) ?? subs[0];
  const liveItems = active?.items.filter((c) => data.liveBySlug.has(c.slug)) ?? [];
  const selected = liveItems.find((c) => c.slug === params.metric)?.slug ?? liveItems[0]?.slug ?? null;

  if (data.error) return <p className="text-sm text-destructive">Não foi possível carregar as métricas: {(data.error as Error).message}</p>;
  if (data.loading) return <GroupSkeleton />;
  return (
    <div className="flex flex-1 flex-col gap-3 lg:min-h-0">
      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:items-start sm:gap-4">
        <div className="min-w-0 flex-1">
          {subs.length > 1 && <TabRow id={`metric-subs-${group.slug}`} tabs={subs.map((s) => ({ id: s.id, label: s.label, count: s.items.length }))} current={active?.id ?? null} onChange={(sub) => params.set({ sub, m: undefined })} />}
        </div>
        <OnlyLiveToggle value={onlyLive} onChange={setOnlyLive} />
      </div>
      {!active ? (
        <p className="text-sm text-muted-foreground">Ainda não há métricas disponíveis neste grupo.</p>
      ) : (
        <MasterDetail items={active.items} live={liveItems} selected={selected} onSelect={(m) => params.set({ m })} data={data} />
      )}
    </div>
  );
}

/** Table on the left, the picked metric's chart filling the rest; ↑ ↓ move through the table. */
function MasterDetail({ items, live, selected, onSelect, data }: {
  items: CatalogItem[];
  live: CatalogItem[];
  selected: string | null;
  onSelect: (slug: string) => void;
  data: ReturnType<typeof useMetricsData>;
}) {
  const [assets, setAssets] = useState<Record<string, string>>({});
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    const i = live.findIndex((c) => c.slug === selected);
    const next = live[Math.min(live.length - 1, Math.max(0, i + (e.key === 'ArrowDown' ? 1 : -1)))];
    if (!next) return;
    e.preventDefault();
    onSelect(next.slug);
    e.currentTarget.querySelector<HTMLElement>(`[data-slug="${next.slug}"]`)?.focus();
  };

  return (
    <div className="grid gap-4 lg:min-h-0 lg:flex-1 lg:grid-cols-[minmax(18rem,24rem)_minmax(0,1fr)] lg:grid-rows-[minmax(0,1fr)]">
      <div onKeyDown={onKeyDown} className="order-2 lg:order-1 lg:min-h-0 lg:overflow-y-auto">
        <MetricTable items={items} data={data} selected={selected} onSelect={onSelect} />
      </div>
      <section className="order-1 flex min-h-[460px] flex-col lg:order-2 lg:min-h-0" aria-live="polite">
        {selected ? (
          <MetricPanel
            key={selected}
            slug={selected}
            asset={assets[selected] ?? null}
            onAssetChange={(a) => setAssets((prev) => ({ ...prev, [selected]: a }))}
            header={(result) => <PanelHeader slug={selected} title={data.liveBySlug.get(selected)?.title ?? ''} result={result} />}
          />
        ) : (
          <p className="text-sm text-muted-foreground">Escolhe uma métrica na tabela.</p>
        )}
      </section>
    </div>
  );
}

function PanelHeader({ slug, title, result }: { slug: string; title: string; result: MetricResult | undefined }) {
  return (
    <div className="flex items-center gap-2">
      <h2 className="truncate text-base font-semibold">{title}</h2>
      {result && (
        <InfoTip label={`Sobre ${title}`}>
          <p>{result.description}</p>
          {result.notes?.map((n) => <p key={n}>{n}</p>)}
          <InfoNote>Informação de mercado, não aconselhamento financeiro.</InfoNote>
        </InfoTip>
      )}
      <Link href={`/dashboard/metrics/${slug}`} className="ml-auto flex shrink-0 items-center gap-1.5 rounded-md px-2 py-1 text-xs text-muted-foreground transition-colors hover:bg-accent hover:text-foreground">
        <Maximize2 className="size-3.5" aria-hidden />
        Abrir
      </Link>
    </div>
  );
}

function GroupSkeleton() {
  return (
    <div className="grid flex-1 gap-4 lg:grid-cols-[minmax(18rem,24rem)_minmax(0,1fr)]">
      <MetricTableSkeleton />
      <ChartSkeleton className="min-h-[460px]" />
    </div>
  );
}
