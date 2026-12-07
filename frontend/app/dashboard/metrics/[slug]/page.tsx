'use client';

import { Suspense } from 'react';
import Link from 'next/link';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { Skeleton } from '@/components/ui/skeleton';
import { MetricPanel } from '@/components/metrics/MetricPanel';
import { PageInfo } from '@/components/layout/page-info';
import { InfoNote } from '@/components/ui/info-tip';
import { STATUS_LABEL, useMetric, useMetricsCatalog } from '@/lib/metrics';
import { CATALOG } from '@/lib/metric-groups';

function MetricDetail() {
  const { slug } = useParams<{ slug: string }>();
  const search = useSearchParams();
  const router = useRouter();
  const asset = search.get('asset');
  const { data: live } = useMetricsCatalog();
  const isLive = live?.some((m) => m.slug === slug);
  const { data } = useMetric(slug, asset);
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
      <MetricPanel slug={slug} asset={asset} onAssetChange={setAsset} />
    </div>
  );
}

export default function MetricPage() {
  return (
    <Suspense fallback={<Skeleton className="min-h-[480px] w-full flex-1" />}>
      <MetricDetail />
    </Suspense>
  );
}
