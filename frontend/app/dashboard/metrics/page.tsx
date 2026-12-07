'use client';

import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Kbd } from '@/components/ui/kbd';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { usePrefetchOnIntent } from '@/lib/prefetch';
import { SUBCATEGORY_LABEL, type CatalogItem } from '@/lib/metrics';
import { CATALOG, groupByKey, groupHref, METRIC_GROUPS, type MetricGroup } from '@/lib/metric-groups';
import { PageInfo } from '@/components/layout/page-info';
import { InfoNote } from '@/components/ui/info-tip';
import { MetricTable, MetricTableSkeleton, OnlyLiveToggle, useMetricsData } from '@/components/metrics/MetricCards';

const UNIVERSES: { id: MetricGroup['universe']; label: string }[] = [
  { id: 'crypto', label: 'Crypto' },
  { id: 'macro', label: 'Macro e TradFi' },
];

export default function MetricsPage() {
  return (
    <Suspense fallback={<MetricTableSkeleton />}>
      <MetricsIndex />
    </Suspense>
  );
}

/** Old links (?grupo=On-Chain) go to the group's own page. */
function useLegacyGroupRedirect() {
  const search = useSearchParams();
  const router = useRouter();
  const legacy = search.get('grupo');
  useEffect(() => {
    const g = legacy && groupByKey(legacy);
    if (g) router.replace(groupHref(g));
  }, [legacy, router]);
}

/** "/" focuses the search box, as on most sites with search. */
function useSlashToFocus() {
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (e.key !== '/' || e.metaKey || e.ctrlKey || t?.closest('input, textarea, [contenteditable="true"]')) return;
      e.preventDefault();
      ref.current?.focus();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);
  return ref;
}

/** Search across every metric; without a search, one tile per group (each group also has its sidebar entry). */
function MetricsIndex() {
  useLegacyGroupRedirect();
  const data = useMetricsData();
  const [q, setQ] = useState('');
  const [onlyLive, setOnlyLive] = useState(true);
  const searchRef = useSlashToFocus();

  const visible = useMemo(() => CATALOG.filter((c) => !onlyLive || data.liveBySlug.has(c.slug)), [onlyLive, data.liveBySlug]);
  const results = useMemo(() => {
    const needle = q.trim().toLowerCase();
    if (!needle) return null;
    const hits = visible.filter((c) => {
      const m = data.liveBySlug.get(c.slug);
      return [c.title, c.slug, c.subcategory, SUBCATEGORY_LABEL[c.subcategory] ?? '', m?.title ?? '', m?.description ?? ''].some((s) => s.toLowerCase().includes(needle));
    });
    return METRIC_GROUPS.map((g) => ({ group: g, items: hits.filter((c) => c.category === g.key) })).filter((r) => r.items.length > 0);
  }, [q, visible, data.liveBySlug]);

  return (
    <div className="space-y-6">
      <PageInfo>
        <p>Gráficos calculados a partir de dados públicos e atualizados todos os dias. Cada grupo tem a sua página na barra lateral.</p>
        <InfoNote>
          {data.live ? `${data.live.length} disponíveis` : '…'} de {CATALOG.length} planeados. Desliga &ldquo;Só as disponíveis&rdquo; para ver os que ainda faltam e porquê.
        </InfoNote>
      </PageInfo>

      <div className="flex flex-wrap items-center gap-3">
        <div className="relative w-full max-w-sm">
          <Input ref={searchRef} type="search" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.key === 'Escape' && (setQ(''), e.currentTarget.blur())} placeholder="Procurar (ex.: MVRV, halving, RSI)" className="h-9 pr-8" aria-label="Procurar métricas" aria-keyshortcuts="/" />
          {!q && <Kbd className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2">/</Kbd>}
        </div>
        <OnlyLiveToggle value={onlyLive} onChange={setOnlyLive} />
      </div>

      {data.error && <p className="text-sm text-destructive">Não foi possível carregar as métricas: {(data.error as Error).message}</p>}
      {data.loading ? <GroupTilesSkeleton /> : results ? <SearchResults results={results} data={data} /> : <GroupTiles items={visible} />}
    </div>
  );
}

function SearchResults({ results, data }: { results: { group: MetricGroup; items: CatalogItem[] }[]; data: ReturnType<typeof useMetricsData> }) {
  if (results.length === 0) return <p className="text-sm text-muted-foreground">Nenhuma métrica encontrada.</p>;
  return (
    <div className="space-y-6">
      {results.map(({ group, items }) => (
        <section key={group.slug} className="space-y-2">
          <h2 className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
            <Link href={groupHref(group)} className="hover:text-foreground">
              {group.label}
            </Link>{' '}
            <span className="font-normal normal-case tracking-normal">· {items.length}</span>
          </h2>
          <MetricTable items={items} data={data} className="max-w-3xl" />
        </section>
      ))}
    </div>
  );
}

function GroupTiles({ items }: { items: CatalogItem[] }) {
  const intent = usePrefetchOnIntent();
  return (
    <div className="space-y-6">
      {UNIVERSES.map((u) => (
        <section key={u.id} className="space-y-2">
          <h2 className="text-xs font-medium uppercase tracking-wider text-muted-foreground">{u.label}</h2>
          <ul className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {METRIC_GROUPS.filter((g) => g.universe === u.id).map((g) => {
              const inGroup = items.filter((c) => c.category === g.key);
              const subs = [...new Set(inGroup.map((c) => SUBCATEGORY_LABEL[c.subcategory] ?? c.subcategory))];
              const href = groupHref(g);
              return (
                <li key={g.slug}>
                  <Link href={href} {...intent(href)} className="flex h-full flex-col gap-2 rounded-md border border-border bg-card p-3 transition-colors hover:border-foreground/25 hover:bg-accent/40">
                    <span className="flex items-center gap-2 text-sm font-medium">
                      <g.icon className="size-4 text-muted-foreground" aria-hidden />
                      {g.label}
                      <span className="ml-auto text-xs font-normal tabular-nums text-muted-foreground">{inGroup.length}</span>
                    </span>
                    <span className="line-clamp-2 text-xs text-muted-foreground">{subs.join(' · ') || 'Ainda sem métricas disponíveis'}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}

function GroupTilesSkeleton() {
  return (
    <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4" aria-busy="true" aria-label="A carregar métricas">
      {Array.from({ length: 8 }, (_, i) => (
        <Skeleton key={i} className="h-[76px] rounded-md" />
      ))}
    </div>
  );
}
