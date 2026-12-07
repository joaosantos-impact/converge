'use client';

import { useCallback } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useCurrency } from '@/app/providers';
import { formatValue, getJson } from './metrics';
import type { LiveTicker } from './live-tickers';

/** One coin of the market table (amounts in US dollars, changes in %). */
export interface CoinMarket {
  id: string;
  symbol: string;
  name: string;
  image: string | null;
  rank: number | null;
  price: number | null;
  change1h: number | null;
  change24h: number | null;
  change7d: number | null;
  change30d: number | null;
  change1y: number | null;
  marketCap: number | null;
  fdv: number | null;
  volume24h: number | null;
  high24h: number | null;
  low24h: number | null;
  circulating: number | null;
  totalSupply: number | null;
  maxSupply: number | null;
  ath: number | null;
  athDate: string | null;
  atl: number | null;
  atlDate: string | null;
  sparkline: number[];
}

export interface DailySeries {
  t: number[];
  v: number[];
}

export interface CoinDetail {
  coin: CoinMarket;
  history: { price: DailySeries; marketCap: DailySeries; volume: DailySeries };
}

export const COIN_PAGES = 5;
const REFRESH_MS = 60_000;

export function useCoins(page: number) {
  return useQuery({
    queryKey: ['coins', page],
    queryFn: () => getJson<CoinMarket[]>(`/api/prices/coins?page=${page}`),
    placeholderData: keepPreviousData,
    staleTime: REFRESH_MS,
    refetchInterval: REFRESH_MS,
  });
}

export function useCoin(id: string) {
  return useQuery({
    queryKey: ['coin', id],
    queryFn: () => getJson<CoinDetail>(`/api/prices/coins/${encodeURIComponent(id)}`),
    staleTime: 2 * REFRESH_MS,
    refetchInterval: 5 * REFRESH_MS,
  });
}

/** A live price is used only when it is near the provider's (same coin, not a namesake on the exchange). */
const LIVE_TOLERANCE = 0.1;

export type Tick = 'up' | 'down' | null;

/** The coin with the exchange's live price, 24h change and range, and its market cap moved with the price. */
export function withLive(c: CoinMarket, t: LiveTicker | undefined): CoinMarket & { tick: Tick } {
  if (!t || !c.price || !(t.price > 0) || Math.abs(t.price / c.price - 1) > LIVE_TOLERANCE) return { ...c, tick: null };
  const scale = t.price / c.price;
  return {
    ...c,
    price: t.price,
    change24h: t.open24h > 0 ? (t.price / t.open24h - 1) * 100 : c.change24h,
    high24h: t.high24h,
    low24h: t.low24h,
    marketCap: c.marketCap === null ? null : c.marketCap * scale,
    fdv: c.fdv === null ? null : c.fdv * scale,
    tick: t.price > t.prev ? 'up' : t.price < t.prev ? 'down' : null,
  };
}

/** The name of the coin open on the page (null elsewhere), from the page's own query. */
export function useCoinName(id: string | null): string | null {
  const { data } = useQuery({
    queryKey: ['coin', id ?? ''],
    queryFn: () => getJson<CoinDetail>(`/api/prices/coins/${encodeURIComponent(id ?? '')}`),
    enabled: !!id,
    staleTime: 2 * REFRESH_MS,
  });
  return id ? (data?.coin.name ?? null) : null;
}

/** Dollar amounts in the reader's currency; `compact` for big ones (1,2 mM €). */
export function useMoney() {
  const { currency, rates, formatPrice } = useCurrency();
  return useCallback(
    (usd: number | null | undefined, compact = false): string => {
      if (usd === null || usd === undefined || !Number.isFinite(usd)) return '—';
      if (!compact) return formatPrice(usd);
      if (currency === 'EUR') return formatValue(usd * rates.EUR, 'eur', true);
      if (currency === 'BTC') return `₿${formatValue(usd * rates.BTC, 'num')}`;
      return formatValue(usd, 'usd', true);
    },
    [currency, rates, formatPrice],
  );
}

/** "+2,54%" / "-19,2%". */
/** Rounded to the two decimals shown, so "-0,001%" reads as a flat 0,00%. */
const shown = (v: number) => Math.round(v * 100) / 100;

export function formatChange(v: number | null | undefined): string {
  if (v === null || v === undefined || !Number.isFinite(v)) return '—';
  const r = shown(v);
  return `${r > 0 ? '+' : r < 0 ? '−' : ''}${Math.abs(r).toLocaleString('pt-PT', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%`;
}

export const changeTone = (v: number | null | undefined) => {
  const r = v === null || v === undefined || !Number.isFinite(v) ? 0 : shown(v);
  return r === 0 ? 'text-muted-foreground' : r > 0 ? 'text-gain' : 'text-loss';
};

/** "20,12 M BTC". */
export function formatSupply(v: number | null | undefined, symbol: string): string {
  if (v === null || v === undefined || !Number.isFinite(v)) return '—';
  return `${formatValue(v, v >= 1e5 ? 'compact' : 'num')}${symbol ? ` ${symbol}` : ''}`;
}
