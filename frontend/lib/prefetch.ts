'use client';

import { useCallback, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { useQueryClient, type QueryClient } from '@tanstack/react-query';
import { metricQueries } from './metrics';

/**
 * Pre-rendering on intent: when the pointer rests on a link (or it gets focus) the next
 * page's code and data start loading, so by the click it usually paints at once.
 */
const PAGE_DATA: Record<string, ((qc: QueryClient) => Promise<unknown>)[]> = {
  '/dashboard/risk': [(qc) => qc.prefetchQuery(metricQueries.cryptoRisk())],
  '/dashboard/risk/historico': [(qc) => qc.prefetchQuery(metricQueries.cryptoRiskHistory())],
  '/dashboard/recession': [(qc) => qc.prefetchQuery(metricQueries.recessionRisk())],
  '/dashboard/liquidity': [(qc) => qc.prefetchQuery(metricQueries.liquidityRisk())],
  '/dashboard/metrics': [(qc) => qc.prefetchQuery(metricQueries.catalog())],
};

function dataFor(href: string): ((qc: QueryClient) => Promise<unknown>)[] {
  const metric = href.match(/^\/dashboard\/metrics\/([^/?#]+)/);
  if (metric) return [(qc) => qc.prefetchQuery(metricQueries.metric(decodeURIComponent(metric[1])))];
  return PAGE_DATA[href.split(/[?#]/)[0]] ?? [];
}

/** Pointer must rest this long: a pass across the sidebar doesn't load every page. */
const INTENT_MS = 80;

export function usePrefetchOnIntent() {
  const router = useRouter();
  const qc = useQueryClient();
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const run = useCallback((href: string) => {
    router.prefetch(href);
    for (const load of dataFor(href)) void load(qc);
  }, [router, qc]);
  return useCallback((href: string) => ({
    onPointerEnter: () => {
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => run(href), INTENT_MS);
    },
    onPointerLeave: () => {
      if (timer.current) clearTimeout(timer.current);
    },
    onFocus: () => run(href),
    onTouchStart: () => run(href),
  }), [run]);
}
