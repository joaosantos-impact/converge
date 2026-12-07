/**
 * Dollar values in euros. Charts use each date's EUR/USD rate (FRED, weekly), so a 2015
 * price is converted at the 2015 rate; latest values (stats, table cells) use today's rate.
 */
import type { Chart, MapChart, Pane, Stat, TimeChart, ValueFormat } from './metrics';

export interface UsdPerEur {
  t: number[];
  v: number[];
}

export interface Fx {
  /** Today's euros per dollar. */
  latest: number;
  /** Euros per dollar on a day (days since 1970); before 1999 the first euro rate. */
  at: (day: number) => number;
}

export function makeFx(history: UsdPerEur | undefined, latestEurPerUsd: number): Fx {
  const t = history?.t ?? [];
  const v = history?.v ?? [];
  const at = (day: number) => {
    if (!t.length || day > t[t.length - 1]) return latestEurPerUsd;
    let lo = 0;
    let hi = t.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (t[mid] <= day) lo = mid;
      else hi = mid - 1;
    }
    return 1 / v[lo];
  };
  return { latest: latestEurPerUsd, at };
}

const isUsd = (f: ValueFormat) => f === 'usd';
const relabel = (s: string | undefined) => s?.replace(/\bUSD\b/g, 'EUR').replace(/\bem dólares\b/g, 'em euros');

export function statsInEur(stats: Stat[] | undefined, fx: Fx): Stat[] | undefined {
  return stats?.map((s) => (isUsd(s.format) ? { ...s, label: relabel(s.label) as string, value: s.value === null ? null : s.value * fx.latest, format: 'eur' } : s));
}

export function valueInEur(value: number | null, format: ValueFormat, fx: Fx): { value: number | null; format: ValueFormat } {
  return isUsd(format) && value !== null ? { value: value * fx.latest, format: 'eur' } : { value, format };
}

function paneInEur(p: Pane, byDate: (x: number) => number, fx: Fx): Pane {
  const left = isUsd(p.format);
  const right = p.right && isUsd(p.right.format);
  if (!left && !right) return { ...p, title: relabel(p.title) };
  const converts = (axis?: 'right') => (axis === 'right' ? right : left);
  const scale = (y: number, axis?: 'right') => (converts(axis) ? y * fx.latest : y);
  const domain = (d: [number, number] | undefined, on: boolean | undefined) => (d && on ? ([d[0] * fx.latest, d[1] * fx.latest] as [number, number]) : d);
  return {
    ...p,
    title: relabel(p.title),
    yLabel: relabel(p.yLabel),
    format: left ? 'eur' : p.format,
    yDomain: domain(p.yDomain, left),
    right: p.right && { ...p.right, format: right ? 'eur' : p.right.format, label: relabel(p.right.label), yDomain: domain(p.right.yDomain, right) },
    series: p.series.map((s) => {
      if (!converts(s.axis)) return s;
      const conv = (ys: number[]) => ys.map((y, i) => y * byDate(s.x[i]));
      return { ...s, label: relabel(s.label) as string, y: conv(s.y), y2: s.y2 && conv(s.y2) };
    }),
    hlines: p.hlines?.map((h) => ({ ...h, y: scale(h.y, h.axis) })),
    hbands: p.hbands?.map((b) => ({ ...b, y0: scale(b.y0, b.axis), y1: scale(b.y1, b.axis) })),
  };
}

function timeInEur(c: TimeChart, fx: Fx): TimeChart {
  // Only calendar x values are dates; "days since an event" use today's rate.
  const byDate = c.xType === 'date' ? fx.at : () => fx.latest;
  return { ...c, panes: c.panes.map((p) => paneInEur(p, byDate, fx)) };
}

function mapInEur(c: MapChart, fx: Fx): MapChart {
  const rate = c.date === undefined ? fx.latest : fx.at(c.date);
  const mul = (v: number | null, r: number) => (v === null ? null : v * r);
  return {
    ...c,
    format: 'eur',
    areas: c.areas.map((a) => ({ ...a, value: mul(a.value, rate) })),
    frames: c.frames?.map((f) => ({ ...f, values: f.values.map((v) => mul(v, fx.at(f.date))) })),
  };
}

/** The same chart with every dollar amount in euros. */
export function chartInEur(c: Chart, fx: Fx): Chart {
  const mul = (v: number | null) => (v === null ? null : v * fx.latest);
  switch (c.kind) {
    case 'time':
      return timeInEur(c, fx);
    case 'map':
      return isUsd(c.format) ? mapInEur(c, fx) : c;
    case 'bars':
      return isUsd(c.format) ? { ...c, format: 'eur', series: c.series.map((s) => ({ ...s, values: s.values.map(mul) })) } : c;
    case 'heatmap':
      return isUsd(c.format) ? { ...c, format: 'eur', values: c.values.map((row) => row.map(mul)) } : c;
    case 'table': {
      if (!c.columns.some((col) => isUsd(col.format))) return c;
      const columns = c.columns.map((col) => (isUsd(col.format) ? { label: relabel(col.label) as string, format: 'eur' as const } : col));
      return { ...c, columns, rows: c.rows.map((r) => ({ ...r, values: r.values.map((v, i) => (isUsd(c.columns[i].format) ? mul(v) : v)) })) };
    }
  }
}
