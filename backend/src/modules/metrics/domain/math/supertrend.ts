import type { TS } from './time-series';

export interface Supertrend {
  line: TS;
  /** 1 in an uptrend (line below the price), -1 in a downtrend. */
  direction: number[];
}

/**
 * Supertrend on closing prices only: the average true range is the Wilder
 * average of absolute daily changes, and the bands sit `mult` ATRs from the close.
 */
export function supertrend(p: TS, period = 10, mult = 3): Supertrend {
  const line: number[] = [];
  const direction: number[] = [];
  let atr = NaN;
  let upper = Infinity;
  let lower = -Infinity;
  let dir = 1;
  for (let i = 0; i < p.v.length; i++) {
    const c = p.v[i];
    const tr = i > 0 ? Math.abs(c - p.v[i - 1]) : 0;
    atr = i < period ? (i === 0 ? tr : (atr * i + tr) / (i + 1)) : (atr * (period - 1) + tr) / period;
    const prev = p.v[i - 1] ?? c;
    upper = c + mult * atr < upper || prev > upper ? c + mult * atr : upper;
    lower = c - mult * atr > lower || prev < lower ? c - mult * atr : lower;
    if (dir === 1 && c < lower) dir = -1;
    else if (dir === -1 && c > upper) dir = 1;
    line.push(i < period ? NaN : dir === 1 ? lower : upper);
    direction.push(dir);
  }
  return { line: { t: p.t, v: line }, direction };
}
