/**
 * Time-series helpers. A series is two parallel arrays: `t` (days since
 * 1970-01-01 UTC, ascending) and `v` (values). NaN marks "no value" inside
 * derived series so arrays stay aligned with `t`.
 */
export interface TS {
  t: number[];
  v: number[];
}

export const EMPTY: TS = { t: [], v: [] };

export function ts(t: number[], v: number[]): TS {
  return { t, v };
}

/** Drop NaN / non-finite points. */
export function clean(s: TS): TS {
  const t: number[] = [];
  const v: number[] = [];
  for (let i = 0; i < s.t.length; i++) {
    if (Number.isFinite(s.v[i])) {
      t.push(s.t[i]);
      v.push(s.v[i]);
    }
  }
  return { t, v };
}

export function map(s: TS, f: (v: number, i: number, t: number) => number): TS {
  return { t: s.t, v: s.v.map((v, i) => f(v, i, s.t[i])) };
}

export function from(s: TS, day: number): TS {
  const i = lowerBound(s.t, day);
  return { t: s.t.slice(i), v: s.v.slice(i) };
}

/** First index with t[i] >= day. */
export function lowerBound(t: number[], day: number): number {
  let lo = 0;
  let hi = t.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (t[mid] < day) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

/** Value at `day`, or the last value before it (as-of join). NaN if none. */
export function asOf(s: TS, day: number): number {
  const i = lowerBound(s.t, day + 1) - 1;
  return i >= 0 ? s.v[i] : NaN;
}

/** Inner-join two series on identical days. */
export function align(a: TS, b: TS): { t: number[]; a: number[]; b: number[] } {
  const t: number[] = [];
  const av: number[] = [];
  const bv: number[] = [];
  let i = 0;
  let j = 0;
  while (i < a.t.length && j < b.t.length) {
    if (a.t[i] === b.t[j]) {
      t.push(a.t[i]);
      av.push(a.v[i]);
      bv.push(b.v[j]);
      i++;
      j++;
    } else if (a.t[i] < b.t[j]) i++;
    else j++;
  }
  return { t, a: av, b: bv };
}

/** Combine two series day by day (inner join). */
export function zip(a: TS, b: TS, f: (x: number, y: number) => number): TS {
  const j = align(a, b);
  return { t: j.t, v: j.a.map((x, k) => f(x, j.b[k])) };
}

/** Put a sparse series (weekly, monthly) on another series' days by carrying the last value forward. */
export function resampleAsOf(s: TS, days: number[]): TS {
  const v: number[] = [];
  let j = -1;
  for (const d of days) {
    while (j + 1 < s.t.length && s.t[j + 1] <= d) j++;
    v.push(j >= 0 ? s.v[j] : NaN);
  }
  return { t: days, v };
}

/** Simple moving average over the last n points (NaN until n points are available). */
export function sma(s: TS, n: number): TS {
  const out = new Array<number>(s.v.length).fill(NaN);
  let sum = 0;
  let count = 0;
  for (let i = 0; i < s.v.length; i++) {
    const x = s.v[i];
    if (Number.isFinite(x)) {
      sum += x;
      count++;
    }
    if (i >= n) {
      const y = s.v[i - n];
      if (Number.isFinite(y)) {
        sum -= y;
        count--;
      }
    }
    if (i >= n - 1 && count === n) out[i] = sum / n;
  }
  return { t: s.t, v: out };
}

/** Exponential moving average, seeded with the SMA of the first n points. */
export function ema(s: TS, n: number): TS {
  const out = new Array<number>(s.v.length).fill(NaN);
  const k = 2 / (n + 1);
  let prev = NaN;
  let seedSum = 0;
  let seedCount = 0;
  for (let i = 0; i < s.v.length; i++) {
    const x = s.v[i];
    if (!Number.isFinite(x)) {
      out[i] = prev;
      continue;
    }
    if (Number.isNaN(prev)) {
      seedSum += x;
      seedCount++;
      if (seedCount === n) {
        prev = seedSum / n;
        out[i] = prev;
      }
      continue;
    }
    prev = x * k + prev * (1 - k);
    out[i] = prev;
  }
  return { t: s.t, v: out };
}

/** Rolling sample standard deviation over the last n points (NaN until all n have a value). */
export function rollingStd(s: TS, n: number): TS {
  const out = new Array<number>(s.v.length).fill(NaN);
  let sum = 0;
  let sq = 0;
  let count = 0;
  for (let i = 0; i < s.v.length; i++) {
    const x = s.v[i];
    if (Number.isFinite(x)) {
      sum += x;
      sq += x * x;
      count++;
    }
    if (i >= n) {
      const y = s.v[i - n];
      if (Number.isFinite(y)) {
        sum -= y;
        sq -= y * y;
        count--;
      }
    }
    if (i >= n - 1 && count === n) {
      const mean = sum / n;
      out[i] = Math.sqrt(Math.max(0, (sq - n * mean * mean) / (n - 1)));
    }
  }
  return { t: s.t, v: out };
}

/** Rolling sum over the last n points (NaN until all n have a value). */
export function rollingSum(s: TS, n: number): TS {
  const out = new Array<number>(s.v.length).fill(NaN);
  let sum = 0;
  let count = 0;
  for (let i = 0; i < s.v.length; i++) {
    const x = s.v[i];
    if (Number.isFinite(x)) {
      sum += x;
      count++;
    }
    if (i >= n) {
      const y = s.v[i - n];
      if (Number.isFinite(y)) {
        sum -= y;
        count--;
      }
    }
    if (i >= n - 1 && count === n) out[i] = sum;
  }
  return { t: s.t, v: out };
}

/** Running sum from the first point. */
export function cumsum(s: TS): TS {
  let acc = 0;
  return { t: s.t, v: s.v.map((x) => (acc += Number.isFinite(x) ? x : 0)) };
}

/** Expanding (all history up to t) standard deviation — no look-ahead. */
export function expandingStd(s: TS): TS {
  let n = 0;
  let mean = 0;
  let m2 = 0;
  return {
    t: s.t,
    v: s.v.map((x) => {
      n++;
      const d = x - mean;
      mean += d / n;
      m2 += d * (x - mean);
      return n > 1 ? Math.sqrt(m2 / (n - 1)) : NaN;
    }),
  };
}

/** Running maximum. */
export function cummax(s: TS): TS {
  let m = -Infinity;
  return { t: s.t, v: s.v.map((x) => (m = Math.max(m, x))) };
}

/** Value `days` calendar days earlier (as-of), for gap-tolerant returns. */
export function lagDays(s: TS, days: number): TS {
  return { t: s.t, v: s.t.map((d) => asOf(s, d - days)) };
}

/** Percent change over `days` calendar days. */
export function pctChangeDays(s: TS, days: number): TS {
  const lag = lagDays(s, days);
  return { t: s.t, v: s.v.map((x, i) => (lag.v[i] > 0 ? (x / lag.v[i] - 1) * 100 : NaN)) };
}

/** Daily log returns, aligned to t (first point NaN). */
export function logReturns(s: TS): TS {
  return { t: s.t, v: s.v.map((x, i) => (i === 0 ? NaN : Math.log(x / s.v[i - 1]))) };
}

/** Rolling Pearson correlation over n points (inputs already aligned). */
export function rollingCorr(t: number[], a: number[], b: number[], n: number): TS {
  const out = new Array<number>(t.length).fill(NaN);
  for (let i = n - 1; i < t.length; i++) {
    let sa = 0, sb = 0, saa = 0, sbb = 0, sab = 0, k = 0;
    for (let j = i - n + 1; j <= i; j++) {
      const x = a[j];
      const y = b[j];
      if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
      sa += x; sb += y; saa += x * x; sbb += y * y; sab += x * y; k++;
    }
    if (k < n * 0.8) continue;
    const cov = sab - (sa * sb) / k;
    const va = saa - (sa * sa) / k;
    const vb = sbb - (sb * sb) / k;
    if (va > 0 && vb > 0) out[i] = cov / Math.sqrt(va * vb);
  }
  return { t, v: out };
}

export function last(s: TS): { t: number; v: number } | null {
  for (let i = s.t.length - 1; i >= 0; i--) if (Number.isFinite(s.v[i])) return { t: s.t[i], v: s.v[i] };
  return null;
}

export function quantile(values: number[], q: number): number {
  const a = values.filter(Number.isFinite).sort((x, y) => x - y);
  if (a.length === 0) return NaN;
  const pos = (a.length - 1) * q;
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  return a[lo] + (a[hi] - a[lo]) * (pos - lo);
}

export function mean(values: number[]): number {
  const a = values.filter(Number.isFinite);
  return a.length ? a.reduce((x, y) => x + y, 0) / a.length : NaN;
}
