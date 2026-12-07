'use client';

import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useCurrency } from '@/app/providers';
import { makeFx, type Fx, type UsdPerEur } from '@/lib/fx';
import { getJson } from '@/lib/metrics';

/** Converts dollar amounts to euros when the reader chose euros; null when they chose dollars. */
export function useEuro(): Fx | null {
  const { currency, rates } = useCurrency();
  const eur = currency === 'EUR';
  const { data } = useQuery({
    queryKey: ['fx', 'usd-per-eur'],
    queryFn: () => getJson<UsdPerEur>('/api/metrics/fx/usd-per-eur'),
    enabled: eur,
    staleTime: 6 * 60 * 60 * 1000,
  });
  return useMemo(() => (eur ? makeFx(data, rates.EUR) : null), [eur, data, rates.EUR]);
}
