/**
 * Event studies on US politics: S&P 500 total return (Shiller, monthly since
 * 1871) after inaugurations and changes of control, and summary rows for the
 * return distributions and z-scores of the politics charts.
 */
import { returnOver } from './math/events';
import { mean, quantile, TS } from './math/time-series';
import { std } from './math/statistics';
import { broadControl, congressTerms, Party, PRESIDENCIES, regimeAt } from './politics';
import { shillerMonthly, totalReturn } from './sp500';
import type { MetricContext } from './definitions/types';

export interface PoliticalEvent {
  day: number;
  label: string;
  /** Party in control after the event. */
  to: Party;
  changed: boolean;
}

export async function monthlyTotalReturn(ctx: MetricContext): Promise<TS> {
  return totalReturn(await shillerMonthly(ctx));
}

/** % total return over `months` months from `day` (NaN when not yet known). */
export const forwardReturn = (tr: TS, day: number, months: number) => returnOver(tr, day, Math.round(months * 30.44));

/** Every inauguration after the first, flagged when the White House changed party. */
export function inaugurations(): PoliticalEvent[] {
  return PRESIDENCIES.slice(1).map((p, i) => ({ day: p.start, label: `${p.name} (${new Date(p.start * 864e5).getUTCFullYear()})`, to: p.party, changed: p.party !== PRESIDENCIES[i].party }));
}

/** Congress starts, flagged when the chosen chamber changed majority. */
export function chamberChanges(chamber: 'house' | 'senate'): PoliticalEvent[] {
  const terms = congressTerms();
  return terms.slice(1).map((c, i) => ({ day: c.start, label: String(new Date(c.start * 864e5).getUTCFullYear()), to: c[chamber], changed: c[chamber] !== terms[i][chamber] }));
}

/** Days where the party holding two of the three branches changed. */
export function broadControlChanges(): PoliticalEvent[] {
  const days = [...PRESIDENCIES.map((p) => p.start), ...congressTerms().map((c) => c.start)].sort((a, b) => a - b);
  const out: PoliticalEvent[] = [];
  let prev: Party | null = null;
  for (const day of days) {
    const r = regimeAt(day);
    if (!r) continue;
    const now = broadControl(r);
    if (prev !== null && now !== prev) out.push({ day, label: String(new Date(day * 864e5).getUTCFullYear()), to: now, changed: true });
    prev = now;
  }
  return out;
}

/** N, median, mean, % positive, worst and best of a set of returns. */
export function distributionRow(values: number[]): (number | null)[] {
  const v = values.filter(Number.isFinite);
  if (!v.length) return [0, null, null, null, null, null];
  return [v.length, quantile(v, 0.5), mean(v), (v.filter((x) => x > 0).length / v.length) * 100, Math.min(...v), Math.max(...v)];
}

/** Mean of a group against the rest and Welch's z (difference over its standard error). */
export function zScoreRow(group: number[], rest: number[]): (number | null)[] {
  const se = Math.sqrt(std(group) ** 2 / group.length + std(rest) ** 2 / rest.length);
  const diff = mean(group) - mean(rest);
  return [group.length, mean(group), mean(rest), diff, Number.isFinite(se) && se > 0 ? diff / se : null];
}
