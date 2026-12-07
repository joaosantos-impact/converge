/** Small statistics toolkit for the macro models (no look-ahead guarantees: full-sample fits). */
import { mean } from './time-series';

export function std(values: number[]): number {
  const a = values.filter(Number.isFinite);
  if (a.length < 2) return NaN;
  const m = mean(a);
  return Math.sqrt(a.reduce((s, x) => s + (x - m) ** 2, 0) / (a.length - 1));
}

export function normalPdf(x: number, mu: number, sigma: number): number {
  const z = (x - mu) / sigma;
  return Math.exp(-0.5 * z * z) / (sigma * Math.sqrt(2 * Math.PI));
}

/** (x − mean) / std over the finite values. */
export function zScores(values: number[]): number[] {
  const m = mean(values);
  const s = std(values);
  return values.map((x) => (s > 0 ? (x - m) / s : NaN));
}

/** Clip to mean ± k standard deviations. */
export function clipSigma(values: number[], k = 2): number[] {
  const m = mean(values);
  const s = std(values);
  return values.map((x) => Math.min(m + k * s, Math.max(m - k * s, x)));
}

/** Scale finite values to 0–1 between their minimum and maximum. */
export function minMax(values: number[]): number[] {
  const a = values.filter(Number.isFinite);
  const lo = Math.min(...a);
  const hi = Math.max(...a);
  return values.map((x) => (hi > lo ? (x - lo) / (hi - lo) : NaN));
}

/** Share of the finite values that are ≤ each value (0–1). */
export function percentileRanks(values: number[]): number[] {
  const sorted = values.filter(Number.isFinite).sort((a, b) => a - b);
  return values.map((x) => (Number.isFinite(x) && sorted.length ? upperBound(sorted, x) / sorted.length : NaN));
}

function upperBound(sorted: number[], x: number): number {
  let lo = 0;
  let hi = sorted.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (sorted[mid] <= x) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

/** Correlation-style matrix X'X / (n − 1) of complete rows (columns already standardised). */
export function covariance(rows: number[][]): number[][] {
  const k = rows[0]?.length ?? 0;
  const c = Array.from({ length: k }, () => new Array<number>(k).fill(0));
  for (const r of rows) for (let i = 0; i < k; i++) for (let j = 0; j < k; j++) c[i][j] += r[i] * r[j];
  return c.map((row) => row.map((v) => v / Math.max(1, rows.length - 1)));
}

/** Leading eigenvector (unit length) and eigenvalue of a symmetric matrix, by power iteration. */
export function firstComponent(m: number[][], iterations = 200): { vector: number[]; value: number } {
  let v = m.map(() => 1 / Math.sqrt(m.length));
  let value = 0;
  for (let it = 0; it < iterations; it++) {
    const w = m.map((row) => row.reduce((s, x, j) => s + x * v[j], 0));
    value = Math.hypot(...w);
    if (value === 0) break;
    v = w.map((x) => x / value);
  }
  return { vector: v, value };
}
