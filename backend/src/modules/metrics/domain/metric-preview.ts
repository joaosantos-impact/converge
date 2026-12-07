import { roundSig } from './chart-compaction';
import type { Chart, Line, MetricResult, Pane, TimeChart, ValueFormat } from './chart-spec';

/** How many points a preview line keeps (enough for a 240 px wide sparkline). */
const LINE_POINTS = 90;
const MAX_BARS = 40;
const MAX_GRID = 10;

/**
 * A small summary of a metric for the index page: a sampled line, a row of bars or
 * a small grid, plus the headline number. Each is a few hundred bytes, so the
 * whole catalog's previews load in one request.
 */
export interface MetricPreview {
  slug: string;
  shape: 'line' | 'bars' | 'grid' | 'none';
  /** line: sampled y values, oldest first; bars: one value per category. */
  values: (number | null)[];
  /** grid: rows × columns (heatmaps and tables). */
  grid?: (number | null)[][];
  /** Risk (0-1) per point or bar, to colour it on the risk scale. */
  colors?: (number | null)[];
  /** Fixed y range (risk lines stay on 0-1). */
  domain?: [number, number];
  log?: boolean;
  headline: { value: number; format: ValueFormat; label?: string } | null;
  asOf: number | null;
}

export function metricPreview(r: MetricResult): MetricPreview {
  const base = { slug: r.slug, asOf: r.asOf, values: [] as (number | null)[] };
  const shape = chartShape(r.chart);
  const round = (a: (number | null)[], digits = 4) => a.map((v) => (v === null ? null : roundSig(v, digits)));
  const colors = shape.colors && round(shape.colors, 2);
  return { ...base, ...shape, values: round(shape.values), grid: shape.grid?.map((row) => round(row)), colors, headline: statHeadline(r) ?? shape.headline ?? null };
}

type Shape = Pick<MetricPreview, 'shape' | 'values' | 'grid' | 'colors' | 'domain' | 'log'> & { headline?: MetricPreview['headline'] };

function chartShape(c: Chart): Shape {
  switch (c.kind) {
    case 'time':
      return lineShape(c);
    case 'bars':
      return { shape: 'bars', values: c.series[0]?.values.slice(0, MAX_BARS) ?? [], colors: c.colorBy?.slice(0, MAX_BARS) };
    case 'map':
      return { shape: 'bars', values: c.areas.map((a) => a.value).filter((v): v is number => v !== null).sort((a, b) => b - a).slice(0, MAX_BARS) };
    case 'heatmap':
      return { shape: 'grid', values: [], grid: c.values.slice(0, MAX_GRID).map((row) => row.slice(0, MAX_GRID)) };
    default:
      return { shape: 'grid', values: [], grid: c.rows.slice(0, MAX_GRID).map((row) => row.values.slice(0, MAX_GRID)) };
  }
}

/** The top pane's main line (its risk line when it has a risk axis), sampled to LINE_POINTS. */
function lineShape(c: TimeChart): Shape {
  const pane = c.panes[0];
  const s = pane && mainLine(pane);
  if (!s) return { shape: 'none', values: [] };
  const axis = s.axis === 'right' && pane.right ? pane.right : pane;
  const idx = sampleIndices(s.y.length, LINE_POINTS);
  const last = lastFinite(s.y);
  return {
    shape: 'line',
    values: idx.map((i) => finiteOrNull(s.y[i])),
    colors: s.colorBy && idx.map((i) => finiteOrNull(s.colorBy![i])),
    domain: axis.format === 'risk' ? [0, 1] : undefined,
    log: axis.yScale === 'log',
    headline: last === null ? null : { value: last, format: axis.format },
  };
}

function mainLine(p: Pane): Line | undefined {
  const usable = (s: Line) => !s.hidden && s.style !== 'band' && s.y.filter(Number.isFinite).length >= 2;
  const riskRight = p.right?.format === 'risk';
  return p.series.find((s) => usable(s) && (s.axis === 'right') === riskRight) ?? p.series.find(usable);
}

/** Indices of the last point of each of `n` equal slices, so the latest reading is always kept. */
export function sampleIndices(len: number, n: number): number[] {
  if (len <= n) return Array.from({ length: len }, (_, i) => i);
  return Array.from({ length: n }, (_, k) => Math.round(((k + 1) * len) / n) - 1);
}

function statHeadline(r: MetricResult): MetricPreview['headline'] | undefined {
  const s = r.stats?.find((x) => x.value !== null && Number.isFinite(x.value));
  return s ? { value: s.value!, format: s.format, label: s.label } : undefined;
}

const finiteOrNull = (v: number | undefined) => (v !== undefined && Number.isFinite(v) ? v : null);

function lastFinite(y: number[]): number | null {
  for (let i = y.length - 1; i >= 0; i--) if (Number.isFinite(y[i])) return y[i];
  return null;
}
