'use client';

import { Suspense } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { Skeleton } from '@/components/ui/skeleton';
import { RiskHistoryExplorer } from '@/components/metrics/RiskHistoryExplorer';
import type { RiskView } from '@/lib/risk-aggregate';

const VIEW_IDS: RiskView[] = ['summary', 'price', 'onchain', 'social'];

/** The risk history explorer on its own page: pick indicators, smooth, re-normalise. */
export default function RiskHistoryPage() {
  return (
    <Suspense fallback={<Skeleton className="min-h-[480px] w-full flex-1" />}>
      <RiskHistoryInner />
    </Suspense>
  );
}

function RiskHistoryInner() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const q = params.get('vista') as RiskView | null;
  const view: RiskView = q && VIEW_IDS.includes(q) ? q : 'summary';
  const setView = (v: RiskView) => router.replace(v === 'summary' ? pathname : `${pathname}?vista=${v}`, { scroll: false });
  return <RiskHistoryExplorer view={view} onViewChange={setView} />;
}
