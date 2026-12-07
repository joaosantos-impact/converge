import { isoToDay } from '../../../market-data/domain/days';
import type { TS } from './time-series';

/** Bitcoin genesis block, 2009-01-03. */
export const GENESIS_DAY = isoToDay('2009-01-03');

export const HALVINGS = ['2012-11-28', '2016-07-09', '2020-05-11', '2024-04-20'].map(isoToDay);

/**
 * Search windows for BTC cycle tops and bottoms. The extreme of each window is
 * taken from the data (closing prices), so the exact day is not hard-coded.
 * The bottom of the cycle that started with the 2025 top is not known yet.
 */
export const TOP_WINDOWS: [string, string][] = [
  ['2011-04-01', '2011-08-31'],
  ['2013-10-01', '2014-01-31'],
  ['2017-11-01', '2018-01-31'],
  ['2021-03-01', '2021-12-31'],
  ['2024-12-01', '2025-12-31'],
];

export const BOTTOM_WINDOWS: [string, string][] = [
  ['2011-10-01', '2011-12-31'],
  ['2014-12-01', '2015-09-30'],
  ['2018-11-01', '2019-02-28'],
  ['2022-06-01', '2022-12-31'],
];

export interface Anchor {
  t: number;
  v: number;
}

/** Max (or min) of the series inside each window that has data. */
export function windowExtremes(s: TS, windows: [string, string][], kind: 'max' | 'min'): Anchor[] {
  const out: Anchor[] = [];
  for (const [a, b] of windows) {
    const from = isoToDay(a);
    const to = isoToDay(b);
    let best: Anchor | null = null;
    for (let i = 0; i < s.t.length; i++) {
      const d = s.t[i];
      if (d < from || d > to || !Number.isFinite(s.v[i])) continue;
      if (!best || (kind === 'max' ? s.v[i] > best.v : s.v[i] < best.v)) best = { t: d, v: s.v[i] };
    }
    if (best) out.push(best);
  }
  return out;
}

export const cycleTops = (s: TS) => windowExtremes(s, TOP_WINDOWS, 'max');
export const cycleBottoms = (s: TS) => windowExtremes(s, BOTTOM_WINDOWS, 'min');

export function daysSinceGenesis(day: number): number {
  return Math.max(1, day - GENESIS_DAY);
}
