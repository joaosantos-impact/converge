export const HISTORY_RANGES = ['24h', '7d', '30d', '90d', '1y', 'all'] as const;
export type HistoryRange = (typeof HISTORY_RANGES)[number];

const HOUR_MS = 60 * 60 * 1000;
const RANGE_MS: Record<Exclude<HistoryRange, 'all'>, number> = {
  '24h': 24 * HOUR_MS,
  '7d': 7 * 24 * HOUR_MS,
  '30d': 30 * 24 * HOUR_MS,
  '90d': 90 * 24 * HOUR_MS,
  '1y': 365 * 24 * HOUR_MS,
};

export function rangeStart(range: HistoryRange, now = Date.now()): Date {
  return range === 'all' ? new Date(0) : new Date(now - RANGE_MS[range]);
}
