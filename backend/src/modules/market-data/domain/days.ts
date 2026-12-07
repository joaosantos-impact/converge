import type { Point } from './series';

const MS_PER_DAY = 86_400_000;

/** Whole days since 1970-01-01 UTC for a timestamp in milliseconds. */
export function msToDay(ms: number): number {
  return Math.floor(ms / MS_PER_DAY);
}

export function secToDay(sec: number): number {
  return Math.floor(sec / 86_400);
}

/** "2024-01-31" or any ISO timestamp → day number (UTC date part). */
export function isoToDay(iso: string): number {
  const d = iso.slice(0, 10);
  const ms = Date.parse(`${d}T00:00:00Z`);
  if (Number.isNaN(ms)) throw new Error(`Invalid date: ${iso}`);
  return msToDay(ms);
}

export function dayToIso(day: number): string {
  return new Date(day * MS_PER_DAY).toISOString().slice(0, 10);
}

export function dayToYear(day: number): number {
  return new Date(day * MS_PER_DAY).getUTCFullYear();
}

export function todayDay(now = Date.now()): number {
  return msToDay(now);
}

/**
 * Sort by day and drop non-finite values. When a day repeats, the last
 * occurrence wins (sources sometimes return a provisional and a final value).
 */
export function normalizePoints(points: Point[]): Point[] {
  const byDay = new Map<number, number>();
  for (const [d, v] of points) {
    if (Number.isInteger(d) && Number.isFinite(v)) byDay.set(d, v);
  }
  return [...byDay.entries()].sort((a, b) => a[0] - b[0]);
}
