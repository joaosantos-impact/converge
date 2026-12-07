'use client';

import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { LayoutGroup, motion } from 'framer-motion';
import { Kbd } from '@/components/ui/kbd';
import { usePrefetchOnIntent } from '@/lib/prefetch';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { CATEGORY_LABEL, formatValue, STATUS_LABEL, SUBCATEGORY_LABEL, useMetricPreviews, useMetricsCatalog, type CatalogItem, type MetricPreview, type MetricSummary } from '@/lib/metrics';
import { MetricThumb } from '@/components/metrics/MetricThumb';
import catalogJson from '@/lib/metric-catalog.json';
import { useHydrated } from '@/lib/use-hydrated';
import { PageInfo } from '@/components/layout/page-info';
import { InfoNote } from '@/components/ui/info-tip';

const CATALOG = catalogJson as CatalogItem[];

// Risk and crypto first, then the rest in catalog order.
const CATEGORY_ORDER = ['Risk', 'Price Metric', 'On-Chain', 'Derivatives', 'Social Media', 'NFT'];

export default function MetricsPage() {
  return (
    <Suspense fallback={<MetricsIndexSkeleton />}>
      <MetricsIndex />
    </Suspense>
  );
}

/** The open group lives in the URL (?grupo=), so Back from a metric returns to it. */
function useGroupParam(): [string | null, (cat: string) => void] {
  const search = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const set = (cat: string) => {
    const sp = new URLSearchParams(search.toString());
    sp.set('grupo', cat);
    router.replace(`${pathname}?${sp}`, { scroll: false });
  };
  return [search.get('grupo'), set];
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

const CARD_GRID = 'grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5';

function MetricsIndexSkeleton({ withSearch = true }: { withSearch?: boolean }) {
  return (
    <div className="space-y-5" aria-busy="true" aria-label="A carregar métricas">
      {withSearch && <Skeleton className="h-9 w-72" />}
      <div className="flex gap-1 border-b border-border pb-2">
        {Array.from({ length: 6 }, (_, i) => (
          <Skeleton key={i} className="h-6 w-24" />
        ))}
      </div>
      <div className={CARD_GRID}>
        {Array.from({ length: 12 }, (_, i) => (
          <Skeleton key={i} className="h-[104px] rounded-md" />
        ))}
      </div>
    </div>
  );
}

function MetricsIndex() {
  // This boundary can hydrate after another component (the command menu) has
  // already fetched the catalog: read it only once hydrated, so the first client
  // render matches the server's.
  const hydrated = useHydrated();
  const catalog = useMetricsCatalog();
  const live = hydrated ? catalog.data : undefined;
  const isLoading = !hydrated || catalog.isLoading;
  const error = hydrated ? catalog.error : null;
  const [q, setQ] = useState('');
  const [onlyLive, setOnlyLive] = useState(true);
  const [tab, setTab] = useGroupParam();
  const searchRef = useSlashToFocus();
  const intent = usePrefetchOnIntent();
  const previews = useMetricPreviews();
  const previewBySlug = useMemo(() => new Map((previews.data ?? []).map((p) => [p.slug, p])), [previews.data]);

  const liveBySlug = useMemo(() => new Map((live ?? []).map((m) => [m.slug, m])), [live]);

  const groups = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const items = CATALOG.filter((c) => {
      const m = liveBySlug.get(c.slug);
      if (onlyLive && !m) return false;
      if (!needle) return true;
      return [c.title, c.slug, c.subcategory, SUBCATEGORY_LABEL[c.subcategory] ?? '', m?.title ?? '', m?.description ?? ''].some((s) => s.toLowerCase().includes(needle));
    });
    const cats = [...new Set(CATALOG.map((c) => c.category))].sort((a, b) => {
      const ia = CATEGORY_ORDER.indexOf(a);
      const ib = CATEGORY_ORDER.indexOf(b);
      return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib);
    });
    return cats
      .map((cat) => {
        const inCat = items.filter((c) => c.category === cat);
        const subs = [...new Set(inCat.map((c) => c.subcategory))].map((sub) => ({ sub, items: inCat.filter((c) => c.subcategory === sub) }));
        return { cat, count: inCat.length, subs };
      })
      .filter((g) => g.count > 0);
  }, [q, onlyLive, liveBySlug]);

  // One group per tab (no long scroll); a search looks across every group.
  const searching = q.trim().length > 0;
  const activeTab = groups.some((g) => g.cat === tab) ? tab! : groups[0]?.cat ?? null;
  const shownGroups = searching ? groups : groups.filter((g) => g.cat === activeTab);

  return (
    <div className="space-y-5">
      <PageInfo>
        <p>Gráficos calculados a partir de dados públicos e atualizados todos os dias.</p>
        <InfoNote>
          {live ? `${live.length} disponíveis` : '…'} de {CATALOG.length} planeados. Desliga &ldquo;Só as disponíveis&rdquo; para ver os que ainda faltam e porquê.
        </InfoNote>
      </PageInfo>

      <div className="flex flex-wrap items-center gap-3">
        <div className="relative w-full max-w-xs">
          <Input ref={searchRef} type="search" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.key === 'Escape' && (setQ(''), e.currentTarget.blur())} placeholder="Procurar (ex.: MVRV, halving, RSI)" className="h-9 pr-8" aria-label="Procurar métricas" aria-keyshortcuts="/" />
          {!q && <Kbd className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2">/</Kbd>}
        </div>
        <label className="flex items-center gap-2 text-xs text-muted-foreground">
          <input type="checkbox" checked={onlyLive} onChange={(e) => setOnlyLive(e.target.checked)} className="accent-primary" />
          Só as disponíveis
        </label>
        <Link
          href="/dashboard/risk"
          {...intent('/dashboard/risk')}
          className="ml-auto text-sm text-muted-foreground transition-colors hover:text-foreground"
        >
          Risco do mercado crypto →
        </Link>
      </div>

      {error && <p className="text-sm text-destructive">Não foi possível carregar as métricas: {(error as Error).message}</p>}
      {isLoading && <MetricsIndexSkeleton withSearch={false} />}

      {!isLoading && groups.length > 0 && <GroupTabs groups={groups} current={activeTab} onChange={setTab} disabled={searching} />}

      {!isLoading &&
        shownGroups.map((g) => (
          <section key={g.cat} className="space-y-3">
            <h2 className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
              {CATEGORY_LABEL[g.cat] ?? g.cat} <span className="font-normal normal-case tracking-normal">· {g.count}</span>
            </h2>
            <div className="space-y-5">
              {g.subs.map(({ sub, items }) => (
                <div key={sub} className="space-y-2">
                  <h3 className="text-[11px] font-medium text-muted-foreground">{SUBCATEGORY_LABEL[sub] ?? sub}</h3>
                  <ul className={CARD_GRID}>
                    {items.map((c) => (
                      <li key={c.slug}>
                        <MetricCard item={c} live={liveBySlug.get(c.slug)} preview={previewBySlug.get(c.slug)} loading={previews.isLoading} intent={intent} />
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </section>
        ))}
      {!isLoading && groups.length === 0 && <p className="text-sm text-muted-foreground">Nenhuma métrica encontrada.</p>}
    </div>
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
  return (
    <Link href={href} {...intent(href)} className="group flex h-full min-h-[104px] flex-col gap-2 rounded-md border border-border bg-card p-3 transition-colors hover:border-foreground/25 hover:bg-accent/40">
      <div className="flex items-start justify-between gap-3">
        <span className="line-clamp-2 text-[13px] leading-snug">{live.title}</span>
        {preview?.headline && <span className="shrink-0 text-[13px] font-medium tabular-nums" title={preview.headline.label}>{formatValue(preview.headline.value, preview.headline.format, ['usd', 'compact'].includes(preview.headline.format))}</span>}
      </div>
      {loading ? <Skeleton className="mt-auto h-12 w-full" /> : <MetricThumb preview={preview} className="mt-auto h-12 w-full" />}
    </Link>
  );
}

function GroupTabs({ groups, current, onChange, disabled }: { groups: { cat: string; count: number }[]; current: string | null; onChange: (cat: string) => void; disabled: boolean }) {
  return (
    <LayoutGroup id="metric-groups">
      <div className="flex flex-wrap gap-1 border-b border-border pb-2" role="tablist" aria-label="Grupos de métricas">
        {groups.map((g) => {
          const on = !disabled && g.cat === current;
          return (
            <button
              key={g.cat}
              type="button"
              role="tab"
              aria-selected={on}
              onClick={() => onChange(g.cat)}
              className={`relative rounded-sm px-2.5 py-1 text-xs transition-colors ${on ? 'font-medium text-foreground' : 'text-muted-foreground hover:bg-accent hover:text-foreground'}`}
            >
              {/* A spring, not a keyframe: a new click mid-slide redirects it from where it is. */}
              {on && <motion.span layoutId="metric-group-pill" className="absolute inset-0 rounded-sm bg-foreground/[0.08]" transition={{ type: 'spring', stiffness: 500, damping: 40 }} />}
              <span className="relative">
                {CATEGORY_LABEL[g.cat] ?? g.cat} <span className="text-muted-foreground">{g.count}</span>
              </span>
            </button>
          );
        })}
      </div>
    </LayoutGroup>
  );
}
