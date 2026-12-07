import { dayToIso } from '../../../market-data/domain/days';
import { last, lagDays, map, sma, TS, zip } from '../math/time-series';
import type { ColorRole, Line, MetricOutput, Pane, Stat, TimeChart, ValueFormat } from '../chart-spec';
import { line } from './helpers';
import type { MetricContext, MetricDef } from './types';

/** NBER recessions as shaded regions, from FRED USREC (monthly 0/1). */
export async function recessionRegions(ctx: MetricContext): Promise<NonNullable<TimeChart['regions']>> {
  const r = await ctx.series('fred.USREC');
  const out: NonNullable<TimeChart['regions']> = [];
  let start: number | null = null;
  r.t.forEach((d, i) => {
    if (r.v[i] >= 1 && start === null) start = d;
    if (r.v[i] < 1 && start !== null) {
      out.push({ x0: start, x1: d - 1, label: 'Recessão' });
      start = null;
    }
  });
  if (start !== null) out.push({ x0: start, x1: r.t[r.t.length - 1] + 30, label: 'Recessão' });
  return out;
}

/** Recession periods (first and last month) for statistics. */
export async function recessionPeriods(ctx: MetricContext): Promise<{ start: number; end: number }[]> {
  return (await recessionRegions(ctx)).map((r) => ({ start: r.x0, end: r.x1 }));
}

export type Transform = 'level' | 'yoy' | 'diff12' | 'ma4' | 'neg';

/** Year-over-year % change (as-of lag of 365 days, so monthly/weekly/quarterly all work). */
export const yoy = (s: TS) => zip(s, lagDays(s, 365), (a, b) => (b !== 0 ? (a / b - 1) * 100 : NaN));

export function transform(s: TS, tf: Transform = 'level', mul = 1): TS {
  let out = s;
  if (tf === 'yoy') return yoy(s);
  if (tf === 'diff12') out = zip(s, lagDays(s, 365), (a, b) => a - b);
  if (tf === 'ma4') out = sma(s, 4);
  if (tf === 'neg') out = map(s, (v) => -v);
  return mul === 1 ? out : map(out, (v) => v * mul);
}

/** [series id, label, transform, multiplier, color] */
export type SeriesSpec = [id: string, label: string, tf?: Transform, mul?: number, color?: ColorRole];

export interface PaneSpec {
  series: SeriesSpec[];
  format: ValueFormat;
  log?: boolean;
  title?: string;
  height?: number;
  hlines?: { y: number; label?: string }[];
  /** Area under a single series instead of a line. */
  area?: boolean;
  /** Bars painted by sign. */
  bars?: boolean;
}

const SLOTS: ColorRole[] = ['s1', 's2', 's3', 's4', 's5', 's6', 's7', 's8'];
const ID = (id: string) => (id.includes('.') ? id : `fred.${id}`);

export async function buildPanes(ctx: MetricContext, panes: PaneSpec[], from?: string): Promise<{ panes: Pane[]; stats: Stat[] }> {
  const stats: Stat[] = [];
  const out: Pane[] = [];
  const fromDay = from ? Math.round(Date.parse(from) / 864e5) : -Infinity;
  for (const p of panes) {
    const series: Line[] = [];
    for (let i = 0; i < p.series.length; i++) {
      const [id, label, tf, mul, color] = p.series[i];
      let s = transform(await ctx.series(ID(id)), tf, mul);
      if (fromDay > -Infinity) {
        const k = s.t.findIndex((d) => d >= fromDay);
        s = k < 0 ? { t: [], v: [] } : { t: s.t.slice(k), v: s.v.slice(k) };
      }
      const c = color ?? SLOTS[i % SLOTS.length];
      series.push(p.bars ? line(label, s, { style: 'bars' }) : line(label, s, { color: c, style: p.area && p.series.length === 1 ? 'area' : 'line' }));
      if (stats.length < 4) stats.push({ label, value: last(s)?.v ?? null, format: p.format });
    }
    out.push({ title: p.title, height: p.height ?? 1, yScale: p.log ? 'log' : 'linear', format: p.format, series, hlines: p.hlines });
  }
  return { panes: out, stats };
}

export interface MacroSpec {
  slug: string;
  title: string;
  category: string;
  subcategory: string;
  description: string;
  panes: PaneSpec[];
  /** Start the chart at this ISO date (default: all history). */
  from?: string;
  /** Shade NBER recessions (default true). */
  recessions?: boolean;
}

/** A chart made only of (transformed) stored series, with recessions shaded. */
export function macroMetric(spec: MacroSpec): MetricDef {
  return {
    slug: spec.slug,
    title: spec.title,
    category: spec.category,
    subcategory: spec.subcategory,
    description: spec.description,
    assets: 'none',
    async compute(ctx): Promise<MetricOutput> {
      const { panes, stats } = await buildPanes(ctx, spec.panes, spec.from);
      const regions = spec.recessions === false ? undefined : await recessionRegions(ctx);
      return { chart: { kind: 'time', xType: 'date', panes, regions }, stats };
    },
  };
}

export const isoMonth = (d: number) => dayToIso(d).slice(0, 7);
