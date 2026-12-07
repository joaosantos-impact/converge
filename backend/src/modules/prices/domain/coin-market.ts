import { DAY_MS } from './kline';

/** One coin of the market table (prices in US dollars). */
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
  /** Prices of the last 7 days, thinned out for a sparkline. */
  sparkline: number[];
}

/** Days since 1970-01-01 UTC and the value on each. */
export interface DailySeries {
  t: number[];
  v: number[];
}

export interface CoinHistory {
  price: DailySeries;
  marketCap: DailySeries;
  volume: DailySeries;
}

export const SPARKLINE_POINTS = 42;
/** Older history is only joined when it meets the recent one within this ratio (same coin, not a namesake). */
const JOIN_TOLERANCE = 0.1;

/** [ms, value] pairs → one value per UTC day (the last one). */
export function toDaily(points: [number, number][]): DailySeries {
  const out: DailySeries = { t: [], v: [] };
  for (const [ms, value] of points) {
    if (!Number.isFinite(value)) continue;
    const day = Math.floor(ms / DAY_MS);
    if (out.t[out.t.length - 1] === day) out.v[out.v.length - 1] = value;
    else if (!out.t.length || day > out.t[out.t.length - 1]) {
      out.t.push(day);
      out.v.push(value);
    }
  }
  return out;
}

/** Older daily prices before the recent ones, if both describe the same coin. */
export function joinHistory(older: DailySeries, recent: DailySeries): DailySeries {
  if (!recent.t.length) return older;
  const first = recent.t[0];
  const i = older.t.indexOf(first);
  const matches = i >= 0 && Math.abs(older.v[i] / recent.v[0] - 1) <= JOIN_TOLERANCE;
  if (!matches) return recent;
  const before = older.t.findIndex((d) => d >= first);
  return { t: [...older.t.slice(0, before), ...recent.t], v: [...older.v.slice(0, before), ...recent.v] };
}

/** Evenly spaced samples, keeping the last value. */
export function thin(values: number[], n = SPARKLINE_POINTS): number[] {
  if (values.length <= n) return values;
  const step = (values.length - 1) / (n - 1);
  return Array.from({ length: n }, (_, i) => values[Math.round(i * step)]);
}
