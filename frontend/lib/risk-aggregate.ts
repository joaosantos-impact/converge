import type { RiskCategory, RiskHistory } from './metrics';

/**
 * Client-side re-aggregation of the risk indicators, so toggles and options
 * apply instantly. Mirrors aggregateRisk() in backend/src/metrics/models.ts:
 * a category is the mean of its selected indicators (when enough of them have
 * a value that day); the summary is the mean of the categories, and needs
 * price and on-chain whenever they have any indicator selected.
 */

export type RiskView = 'summary' | RiskCategory;

export interface AggregateOptions {
  /** Trailing simple moving average in days (0 = none). */
  movingAverage: number;
  /** Stretch the result so its own historical min is 0 and max is 1. */
  renormalize: boolean;
}

const CATEGORIES: RiskCategory[] = ['price', 'onchain', 'social'];
const REQUIRED: RiskCategory[] = ['price', 'onchain'];

function categoryMean(h: RiskHistory, selected: Set<string>, cat: RiskCategory): number[] | null {
  const members = h.indicators.filter((i) => i.category === cat && selected.has(i.id));
  if (members.length === 0) return null;
  const min = Math.min(h.categoryMin[cat], members.length);
  return h.t.map((_, d) => {
    let sum = 0;
    let n = 0;
    for (const m of members) {
      const v = m.v[d];
      if (v !== null && Number.isFinite(v)) {
        sum += v;
        n++;
      }
    }
    return n >= min ? sum / n : NaN;
  });
}

export function sma(values: number[], n: number): number[] {
  if (n <= 1) return values;
  const out = new Array<number>(values.length).fill(NaN);
  let sum = 0;
  let count = 0;
  for (let i = 0; i < values.length; i++) {
    if (Number.isFinite(values[i])) {
      sum += values[i];
      count++;
    }
    const j = i - n;
    if (j >= 0 && Number.isFinite(values[j])) {
      sum -= values[j];
      count--;
    }
    if (i >= n - 1 && count >= Math.ceil(n * 0.8)) out[i] = sum / count;
  }
  return out;
}

export function renormalize(values: number[]): number[] {
  let lo = Infinity;
  let hi = -Infinity;
  for (const v of values) {
    if (!Number.isFinite(v)) continue;
    if (v < lo) lo = v;
    if (v > hi) hi = v;
  }
  if (!(hi > lo)) return values;
  return values.map((v) => (Number.isFinite(v) ? (v - lo) / (hi - lo) : NaN));
}

/** The aggregate risk for a view and selection, one value per day of `h.t` (NaN = none). */
export function aggregateRisk(h: RiskHistory, selected: Set<string>, view: RiskView, opts: AggregateOptions): number[] {
  let out: number[];
  if (view !== 'summary') {
    out = categoryMean(h, selected, view) ?? h.t.map(() => NaN);
  } else {
    const cats = CATEGORIES.map((c) => ({ c, v: categoryMean(h, selected, c) })).filter((x): x is { c: RiskCategory; v: number[] } => x.v !== null);
    const required = cats.filter((x) => REQUIRED.includes(x.c));
    out = h.t.map((_, d) => {
      if (required.some((x) => !Number.isFinite(x.v[d]))) return NaN;
      let sum = 0;
      let n = 0;
      for (const x of cats) {
        if (Number.isFinite(x.v[d])) {
          sum += x.v[d];
          n++;
        }
      }
      return n > 0 ? sum / n : NaN;
    });
  }
  if (opts.movingAverage > 1) out = sma(out, opts.movingAverage);
  if (opts.renormalize) out = renormalize(out);
  return out;
}

/** Indicators that count by default (weight 1), as on the server. */
export function defaultSelection(h: RiskHistory): Set<string> {
  return new Set(h.indicators.filter((i) => i.weight > 0).map((i) => i.id));
}
