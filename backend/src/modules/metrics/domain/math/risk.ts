import { ols } from './regression';
import { Anchor, cycleBottoms, cycleTops, daysSinceGenesis } from './cycles';
import { quantile, TS } from './time-series';

/**
 * Risk in [0, 1] = position of a value between a lower and an upper band,
 * on a log or linear scale, clamped at both ends. This is how every risk
 * indicator in the app is built (see docs/revamp/PLANO.md §4.1).
 */
export type Scale = 'log' | 'linear';

/**
 * How a band moves over time:
 * - constant: flat line (mean of the anchors)
 * - powerLaw: straight line in log(value) vs log(days since genesis) — "diminishing returns"
 * - exponential: straight line in log(value) vs days
 * - linear: straight line in value vs days
 */
export type BandFit = 'constant' | 'powerLaw' | 'exponential' | 'linear';

export type BandRule =
  | { from: 'tops' | 'bottoms'; fit: BandFit }
  | { from: 'quantile'; q: number }
  | { from: 'value'; value: number };

export interface RiskConfig {
  scale: Scale;
  lower: BandRule;
  upper: BandRule;
}

export type BandFn = (day: number) => number;

const tf = (scale: Scale) => (v: number) => (scale === 'log' ? Math.log10(v) : v);
const inv = (scale: Scale) => (v: number) => (scale === 'log' ? 10 ** v : v);

/** Band in the *original* units as a function of day. */
export function fitBand(anchors: Anchor[], fit: BandFit, scale: Scale): BandFn {
  const f = tf(scale);
  const g = inv(scale);
  const ys = anchors.map((a) => f(a.v));
  if (fit === 'constant' || anchors.length < 2) {
    const m = ys.reduce((x, y) => x + y, 0) / Math.max(1, ys.length);
    return () => g(m);
  }
  if (fit === 'powerLaw') {
    const { a, b } = ols(anchors.map((p) => Math.log10(daysSinceGenesis(p.t))), ys);
    return (day) => g(a + b * Math.log10(daysSinceGenesis(day)));
  }
  // exponential (in log scale) or linear (in linear scale): straight line vs days
  const { a, b } = ols(anchors.map((p) => p.t), ys);
  return (day) => g(a + b * day);
}

export function bandFromRule(s: TS, rule: BandRule, scale: Scale): { fn: BandFn; anchors: Anchor[] } {
  if (rule.from === 'value') return { fn: () => rule.value, anchors: [] };
  if (rule.from === 'quantile') {
    const vals = scale === 'log' ? s.v.filter((x) => x > 0) : s.v;
    const q = quantile(vals, rule.q);
    return { fn: () => q, anchors: [] };
  }
  const anchors = rule.from === 'tops' ? cycleTops(s) : cycleBottoms(s);
  return { fn: fitBand(anchors, rule.fit, scale), anchors };
}

export function positionBetween(v: number, lo: number, hi: number, scale: Scale): number {
  if (!Number.isFinite(v) || !Number.isFinite(lo) || !Number.isFinite(hi)) return NaN;
  if (scale === 'log') {
    if (v <= 0 || lo <= 0 || hi <= 0) return NaN;
    v = Math.log10(v);
    lo = Math.log10(lo);
    hi = Math.log10(hi);
  }
  if (hi === lo) return NaN;
  return Math.min(1, Math.max(0, (v - lo) / (hi - lo)));
}

export interface RiskResult {
  risk: TS;
  lower: TS;
  upper: TS;
  anchors: { lower: Anchor[]; upper: Anchor[] };
}

export function computeRisk(s: TS, cfg: RiskConfig): RiskResult {
  const lo = bandFromRule(s, cfg.lower, cfg.scale);
  const hi = bandFromRule(s, cfg.upper, cfg.scale);
  const lower: TS = { t: s.t, v: s.t.map(lo.fn) };
  const upper: TS = { t: s.t, v: s.t.map(hi.fn) };
  return {
    risk: { t: s.t, v: s.v.map((x, i) => positionBetween(x, lower.v[i], upper.v[i], cfg.scale)) },
    lower,
    upper,
    anchors: { lower: lo.anchors, upper: hi.anchors },
  };
}

/**
 * Risk for assets without several full cycles (altcoins): fit a power law of
 * price vs days since the first price, then put the bands at low/high
 * quantiles of the residuals. Needs ~2 years of data to mean anything.
 */
export function quantileRegressionRisk(s: TS, qLow = 0.03, qHigh = 0.97): RiskResult | null {
  if (s.t.length < 730) return null;
  const t0 = s.t[0] - 30; // avoid log(0) and an over-steep start
  const x = s.t.map((d) => Math.log10(d - t0));
  const y = s.v.map((v) => (v > 0 ? Math.log10(v) : NaN));
  const { a, b } = ols(x, y);
  const resid = y.map((yy, i) => yy - (a + b * x[i]));
  const rl = quantile(resid, qLow);
  const rh = quantile(resid, qHigh);
  const lower: TS = { t: s.t, v: x.map((xx) => 10 ** (a + b * xx + rl)) };
  const upper: TS = { t: s.t, v: x.map((xx) => 10 ** (a + b * xx + rh)) };
  return {
    risk: { t: s.t, v: s.v.map((v, i) => positionBetween(v, lower.v[i], upper.v[i], 'log')) },
    lower,
    upper,
    anchors: { lower: [], upper: [] },
  };
}

/**
 * Risk for stocks, indices and commodities: fit a straight line to log(price)
 * vs days (constant compound growth) and put the bands at low/high quantiles
 * of the residuals. Like `quantileRegressionRisk`, it uses the whole history.
 */
export function logLinearRisk(s: TS, qLow = 0.03, qHigh = 0.97): RiskResult | null {
  if (s.t.length < 730) return null;
  const y = s.v.map((v) => (v > 0 ? Math.log10(v) : NaN));
  const { a, b } = ols(s.t, y);
  const resid = y.map((yy, i) => yy - (a + b * s.t[i]));
  const rl = quantile(resid, qLow);
  const rh = quantile(resid, qHigh);
  const lower: TS = { t: s.t, v: s.t.map((d) => 10 ** (a + b * d + rl)) };
  const upper: TS = { t: s.t, v: s.t.map((d) => 10 ** (a + b * d + rh)) };
  return {
    risk: { t: s.t, v: s.v.map((v, i) => positionBetween(v, lower.v[i], upper.v[i], 'log')) },
    lower,
    upper,
    anchors: { lower: [], upper: [] },
  };
}
