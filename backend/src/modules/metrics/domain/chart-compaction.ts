import type { BarChart, Chart, HeatmapChart, Line, MapChart, MetricOutput, TableChart, TimeChart } from './chart-spec';

/** Long daily lines (a century of S&P 500 days) are thinned to at most this many points; crypto histories (about 6 000 days) stay whole. */
const MAX_LINE_POINTS = 8000;

/** Round to `digits` significant digits (keeps JSON small; charts never need more). */
export function roundSig(x: number, digits = 6): number | null {
  if (!Number.isFinite(x)) return null;
  if (x === 0) return 0;
  return Number(x.toPrecision(digits));
}

const roundAll = (values: number[], digits?: number) => values.map((v) => roundSig(v, digits) as number);
const roundNullable = (values: (number | null)[], digits: number) => values.map((v) => (v === null ? null : roundSig(v, digits)));

/** Round every value array of a chart in place and report the last date it covers. */
export function compactChart(chart: Chart): number | null {
  switch (chart.kind) {
    case 'time':
      return compactTime(chart);
    case 'heatmap':
      compactHeatmap(chart);
      return null;
    case 'bars':
      compactBars(chart);
      return null;
    case 'map':
      compactMap(chart);
      return chart.date ?? null;
    default:
      compactTable(chart);
      return null;
  }
}

function compactTime(chart: TimeChart): number | null {
  let asOf: number | null = null;
  for (const s of chart.panes.flatMap((p) => p.series)) {
    thinLine(s);
    s.y = roundAll(s.y);
    if (s.y2) s.y2 = roundAll(s.y2);
    if (s.colorBy) s.colorBy = roundAll(s.colorBy, 3);
    const lastX = s.x[s.x.length - 1];
    if (chart.xType === 'date' && lastX !== undefined && (asOf === null || lastX > asOf)) asOf = lastX;
  }
  return asOf;
}

/** Keep every k-th point (and the last) of a long continuous line; bars and dots are left whole. */
function thinLine(s: Line) {
  if (s.x.length <= MAX_LINE_POINTS || s.style === 'bars' || s.style === 'dots') return;
  const n = s.x.length; // read once: s.x is replaced below, and every array must keep the same indices
  const step = Math.ceil(n / MAX_LINE_POINTS);
  const keep = (i: number) => i % step === 0 || i === n - 1;
  const pick = <T>(a: T[]) => a.filter((_, i) => keep(i));
  s.x = pick(s.x);
  s.y = pick(s.y);
  if (s.y2) s.y2 = pick(s.y2);
  if (s.colorBy) s.colorBy = pick(s.colorBy);
}

function compactHeatmap(chart: HeatmapChart) {
  chart.values = chart.values.map((row) => roundNullable(row, 4));
}

function compactBars(chart: BarChart) {
  for (const s of chart.series) s.values = roundNullable(s.values, 5);
  if (chart.colorBy) chart.colorBy = roundAll(chart.colorBy, 3);
}

function compactMap(chart: MapChart) {
  for (const a of chart.areas) a.value = a.value === null ? null : roundSig(a.value, 5);
  for (const f of chart.frames ?? []) f.values = roundNullable(f.values, 4);
}

function compactTable(chart: TableChart) {
  for (const r of chart.rows) r.values = roundNullable(r.values, 5);
}

export function isEmptyOutput(out: MetricOutput): boolean {
  const c = out.chart;
  if (c.kind === 'time') return c.panes.every((p) => p.series.every((s) => s.x.length === 0));
  if (c.kind === 'heatmap' || c.kind === 'table') return c.rows.length === 0;
  if (c.kind === 'map') return c.areas.every((a) => a.value === null);
  return c.categories.length === 0;
}
