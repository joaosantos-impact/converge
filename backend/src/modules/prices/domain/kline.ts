export type KlineInterval = '1h' | '4h' | '1d' | '1w';

export interface Kline {
  timestamp: string;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export const DAY_MS = 24 * 60 * 60 * 1000;

const CANDLES_PER_DAY: Record<KlineInterval, number> = { '1h': 24, '4h': 6, '1d': 1, '1w': 1 };

export function candlesFor(interval: KlineInterval, days: number, max: number): number {
  return Math.min(days * CANDLES_PER_DAY[interval], max);
}

/** Merge pages: one candle per open time, oldest first. */
export function mergeKlines(pages: Kline[][]): Kline[] {
  const byTime = new Map<string, Kline>();
  for (const k of pages.flat()) if (!byTime.has(k.timestamp)) byTime.set(k.timestamp, k);
  return [...byTime.values()].sort((a, b) => Date.parse(a.timestamp) - Date.parse(b.timestamp));
}
