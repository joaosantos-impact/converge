import { daysSinceGenesis } from './cycles';
import { quantile, TS } from './time-series';

/** Ordinary least squares y = a + b·x. */
export function ols(x: number[], y: number[]): { a: number; b: number; r2: number } {
  let n = 0, sx = 0, sy = 0, sxx = 0, sxy = 0, syy = 0;
  for (let i = 0; i < x.length; i++) {
    if (!Number.isFinite(x[i]) || !Number.isFinite(y[i])) continue;
    n++; sx += x[i]; sy += y[i]; sxx += x[i] * x[i]; sxy += x[i] * y[i]; syy += y[i] * y[i];
  }
  if (n < 2) return { a: NaN, b: NaN, r2: NaN };
  const b = (n * sxy - sx * sy) / (n * sxx - sx * sx);
  const a = (sy - b * sx) / n;
  const ssTot = syy - (sy * sy) / n;
  let ssRes = 0;
  for (let i = 0; i < x.length; i++) {
    if (!Number.isFinite(x[i]) || !Number.isFinite(y[i])) continue;
    ssRes += (y[i] - (a + b * x[i])) ** 2;
  }
  return { a, b, r2: ssTot > 0 ? 1 - ssRes / ssTot : NaN };
}

/** log10(price) = a + b·log10(days since origin), with residual quantile bands. */
export function logLogFit(p: TS, origin?: number) {
  const x0 = (d: number) => (origin === undefined ? daysSinceGenesis(d) : Math.max(1, d - origin));
  const x = p.t.map((d) => Math.log10(x0(d)));
  const y = p.v.map((v) => Math.log10(v));
  const { a, b, r2 } = ols(x, y);
  const resid = y.map((yy, i) => yy - (a + b * x[i]));
  const at = (q: number): TS => {
    const r = quantile(resid, q);
    return { t: p.t, v: x.map((xx) => 10 ** (a + b * xx + r)) };
  };
  const mid: TS = { t: p.t, v: x.map((xx) => 10 ** (a + b * xx)) };
  return { a, b, r2, mid, at };
}
