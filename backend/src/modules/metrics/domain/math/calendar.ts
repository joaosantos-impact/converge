/**
 * Calendar resampling: daily forward fill and monthly / yearly buckets.
 * Days are days since 1970-01-01 UTC, as everywhere else.
 */
import type { TS } from './time-series';

const DAY_MS = 864e5;

export const yearOfDay = (day: number) => new Date(day * DAY_MS).getUTCFullYear();
export const monthOfDay = (day: number) => new Date(day * DAY_MS).getUTCMonth();

/** First day of the month that contains `day`. */
export function monthStart(day: number): number {
  const d = new Date(day * DAY_MS);
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1) / DAY_MS;
}

export const dayOf = (year: number, month = 0, date = 1) => Date.UTC(year, month, date) / DAY_MS;

/** One point per calendar day, carrying the last value over gaps (weekends, holidays). */
export function fillDaily(s: TS): TS {
  if (s.t.length === 0) return s;
  const t: number[] = [];
  const v: number[] = [];
  let j = 0;
  for (let d = s.t[0]; d <= s.t[s.t.length - 1]; d++) {
    while (j + 1 < s.t.length && s.t[j + 1] <= d) j++;
    t.push(d);
    v.push(s.v[j]);
  }
  return { t, v };
}

/** One point per month (keyed on the month's first day): the last value, or the mean of the month. */
export function toMonthly(s: TS, how: 'last' | 'mean' = 'last'): TS {
  const t: number[] = [];
  const v: number[] = [];
  let sum = 0;
  let n = 0;
  for (let i = 0; i < s.t.length; i++) {
    if (!Number.isFinite(s.v[i])) continue;
    const m = monthStart(s.t[i]);
    if (t.length === 0 || t[t.length - 1] !== m) {
      t.push(m);
      v.push(NaN);
      sum = 0;
      n = 0;
    }
    sum += s.v[i];
    n++;
    v[v.length - 1] = how === 'mean' ? sum / n : s.v[i];
  }
  return { t, v };
}

/** Last value of each calendar year, keyed by year. */
export function yearEnds(s: TS): Map<number, number> {
  const out = new Map<number, number>();
  s.t.forEach((d, i) => {
    if (Number.isFinite(s.v[i])) out.set(yearOfDay(d), s.v[i]);
  });
  return out;
}

/** Calendar-year returns (%) from year-end values: return of year y = end(y) / end(y−1) − 1. */
export function calendarYearReturns(s: TS): Map<number, number> {
  const ends = yearEnds(s);
  const out = new Map<number, number>();
  for (const [y, v] of ends) {
    const prev = ends.get(y - 1);
    if (prev !== undefined && prev > 0) out.set(y, (v / prev - 1) * 100);
  }
  return out;
}
