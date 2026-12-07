import { asOf, lowerBound, TS } from './time-series';

/**
 * Event studies: find dated events in a series and follow another series
 * from each event. Days are days since 1970-01-01.
 */

/**
 * Days where `s` crosses zero downward (`dir` -1) or upward (+1). A crossing
 * only counts if the series stayed on the other side for `minDays` before it
 * and no event of the same kind happened in the previous `gapDays`.
 */
export function zeroCrossings(s: TS, dir: 1 | -1, minDays = 30, gapDays = 365): number[] {
  const out: number[] = [];
  let sideSince = s.t[0] ?? 0;
  for (let i = 1; i < s.t.length; i++) {
    const a = s.v[i - 1];
    const b = s.v[i];
    if (!Number.isFinite(a) || !Number.isFinite(b)) continue;
    const crossed = dir === -1 ? a >= 0 && b < 0 : a <= 0 && b > 0;
    if (crossed) {
      if (s.t[i] - sideSince >= minDays && (out.length === 0 || s.t[i] - out[out.length - 1] >= gapDays)) out.push(s.t[i]);
    }
    if (Math.sign(a) !== Math.sign(b)) sideSince = s.t[i];
  }
  return out;
}

/**
 * The path of `s` around `day`, as % change from its value on that day.
 * x is days relative to the event (negative before it).
 */
export function pathFrom(s: TS, day: number, after: number, before = 0): TS {
  const base = asOf(s, day);
  if (!(base > 0)) return { t: [], v: [] };
  const i0 = lowerBound(s.t, day - before);
  const i1 = lowerBound(s.t, day + after + 1);
  const t: number[] = [];
  const v: number[] = [];
  for (let i = i0; i < i1; i++) {
    t.push(s.t[i] - day);
    v.push((s.v[i] / base - 1) * 100);
  }
  return { t, v };
}

/** % change of `s` from `day` to `day + days` (as-of both ends); NaN if the end is in the future. */
export function returnOver(s: TS, day: number, days: number): number {
  const end = day + days;
  if (s.t.length === 0 || end > s.t[s.t.length - 1]) return NaN;
  const a = asOf(s, day);
  const b = asOf(s, end);
  return a > 0 ? (b / a - 1) * 100 : NaN;
}

/** Lowest point of `s` in (day, day + days], as % from `day`, and when it happened. */
export function lowAfter(s: TS, day: number, days: number): { pct: number; day: number } | null {
  const base = asOf(s, day);
  if (!(base > 0)) return null;
  const i0 = lowerBound(s.t, day + 1);
  const i1 = lowerBound(s.t, day + days + 1);
  if (i0 >= i1) return null;
  let k = i0;
  for (let i = i0; i < i1; i++) if (s.v[i] < s.v[k]) k = i;
  return { pct: (s.v[k] / base - 1) * 100, day: s.t[k] };
}

/** Largest peak-to-trough fall of `s` within [d0, d1], in % (negative). */
export function maxDrawdown(s: TS, d0: number, d1: number): number {
  const i0 = lowerBound(s.t, d0);
  const i1 = lowerBound(s.t, d1 + 1);
  let peak = -Infinity;
  let dd = 0;
  for (let i = i0; i < i1; i++) {
    const v = s.v[i];
    if (!Number.isFinite(v)) continue;
    if (v > peak) peak = v;
    dd = Math.min(dd, (v / peak - 1) * 100);
  }
  return i1 > i0 ? dd : NaN;
}

export interface Swing {
  kind: 'bull' | 'bear';
  start: number;
  end: number;
  /** % change from start to end. */
  change: number;
  /** True for the last swing, which has not been confirmed by a reversal yet. */
  open: boolean;
}

/**
 * Bull and bear markets with the usual 20% rule: a bear market is a fall of at
 * least `threshold` from a peak, a bull market a rise of at least `threshold`
 * from a trough. Swings alternate; each ends at the extreme before the reversal.
 */
export function swings(s: TS, threshold = 0.2): Swing[] {
  if (s.t.length < 2) return [];
  const out: Swing[] = [];
  const state: SwingState = { kind: null, start: 0, extreme: 0, high: 0, low: 0 };
  for (let i = 1; i < s.t.length; i++) {
    if (!(s.v[i] > 0)) continue;
    if (state.kind === null) detectFirstSwing(s, i, state, threshold);
    else {
      const closed = advanceSwing(s, i, state, threshold);
      if (closed) out.push(closed);
    }
  }
  if (state.kind) out.push(makeSwing(s, state.kind, state.start, s.t.length - 1, true));
  return out;
}

type SwingKind = Swing['kind'];

interface SwingState {
  kind: SwingKind | null;
  /** Index where the current swing started. */
  start: number;
  /** Running extreme of the current swing (peak in a bull, trough in a bear). */
  extreme: number;
  /** Highest and lowest index seen before the first swing is known. */
  high: number;
  low: number;
}

function makeSwing(s: TS, kind: SwingKind, from: number, to: number, open: boolean): Swing {
  return { kind, start: s.t[from], end: s.t[to], change: (s.v[to] / s.v[from] - 1) * 100, open };
}

/** Before any swing: wait for the first move of `threshold` from the high or the low. */
function detectFirstSwing(s: TS, i: number, state: SwingState, threshold: number) {
  const v = s.v[i];
  if (v > s.v[state.high]) state.high = i;
  if (v < s.v[state.low]) state.low = i;
  if (v <= s.v[state.high] * (1 - threshold)) Object.assign(state, { kind: 'bear', start: state.high, extreme: i });
  else if (v >= s.v[state.low] * (1 + threshold)) Object.assign(state, { kind: 'bull', start: state.low, extreme: i });
}

/** Extend the current swing, or close it on a reversal of `threshold` and return it. */
function advanceSwing(s: TS, i: number, state: SwingState, threshold: number): Swing | null {
  const bull = state.kind === 'bull';
  const v = s.v[i];
  const extreme = s.v[state.extreme];
  if (bull ? v > extreme : v < extreme) {
    state.extreme = i;
    return null;
  }
  const reversed = bull ? v <= extreme * (1 - threshold) : v >= extreme * (1 + threshold);
  if (!reversed) return null;
  const closed = makeSwing(s, state.kind!, state.start, state.extreme, false);
  Object.assign(state, { kind: bull ? 'bear' : 'bull', start: state.extreme, extreme: i });
  return closed;
}

export interface Episode {
  /** First negative day. */
  start: number;
  /** First day back above zero after the last negative run, or null while still inverted. */
  end: number | null;
  /** Days spent below zero during the episode. */
  daysBelow: number;
}

/** Runs of consecutive days below zero: [first day, last day]. */
function negativeRuns(s: TS): [number, number][] {
  const runs: [number, number][] = [];
  for (let i = 0; i < s.t.length; i++) {
    if (!(s.v[i] < 0)) continue;
    const prev = runs[runs.length - 1];
    if (prev && i > 0 && s.v[i - 1] < 0) prev[1] = s.t[i];
    else runs.push([s.t[i], s.t[i]]);
  }
  return runs;
}

/**
 * Inversion episodes of a spread: runs below zero of at least `minRun` days,
 * merged when less than `mergeGap` days apart, and only after `minBefore`
 * days of data (so a series that starts inverted does not count).
 */
export function belowZeroEpisodes(s: TS, minRun = 5, mergeGap = 180, minBefore = 90): Episode[] {
  const out: Episode[] = [];
  const lastDay = s.t[s.t.length - 1];
  for (const [a, b] of negativeRuns(s).filter(([a, b]) => b - a + 1 >= minRun && a - s.t[0] >= minBefore)) {
    const prev = out[out.length - 1];
    const end = b === lastDay ? null : s.t[lowerBound(s.t, b + 1)];
    if (prev && prev.end !== null && a - prev.end < mergeGap) {
      prev.end = end;
      prev.daysBelow += b - a + 1;
    } else out.push({ start: a, end, daysBelow: b - a + 1 });
  }
  return out;
}
