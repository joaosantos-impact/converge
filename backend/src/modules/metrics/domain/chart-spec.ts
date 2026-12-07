/**
 * What a metric returns: a declarative chart the frontend renders generically.
 * Mirrored in frontend/lib/metrics.ts — keep both in sync.
 *
 * Colors are roles, not hex: s1–s8 are the categorical slots in fixed order,
 * `ink` the primary text color (used for price), `muted` a recessive gray.
 * `colorBy` paints a line by a 0–1 value with the diverging risk scale.
 */
export type ColorRole = 's1' | 's2' | 's3' | 's4' | 's5' | 's6' | 's7' | 's8' | 'ink' | 'muted';
export type ValueFormat = 'usd' | 'pct' | 'num' | 'ratio' | 'risk' | 'compact' | 'multiple';

export interface Line {
  label: string;
  x: number[];
  y: number[];
  style: 'line' | 'area' | 'bars' | 'dots' | 'band';
  /** For style "band": the upper edge (y is the lower edge). */
  y2?: number[];
  color?: ColorRole;
  colorBy?: number[];
  /** Legend labels for the colorBy scale ends (0 and 1); default "0" / "1 risco". */
  scale?: [string, string];
  width?: number;
  dash?: boolean;
  /** Start hidden (toggle in the legend). */
  hidden?: boolean;
  /** Plot against the pane's right axis (`Pane.right`) instead of the left one. */
  axis?: 'right';
}

export interface Pane {
  title?: string;
  height: number; // relative weight
  yScale: 'log' | 'linear';
  format: ValueFormat;
  series: Line[];
  /** Name of the left axis, drawn above it (only when there is a right axis). */
  yLabel?: string;
  /** A second y axis on the right, for series with `axis: 'right'` (e.g. risk 0–1 over a log price). */
  right?: { yScale: 'log' | 'linear'; format: ValueFormat; yDomain?: [number, number]; label?: string };
  hlines?: { y: number; label?: string; axis?: 'right' }[];
  markers?: { x: number; label: string; tone: 'up' | 'down' | 'neutral' }[];
  yDomain?: [number, number];
}

export interface TimeChart {
  kind: 'time';
  /** "date": x is days since 1970-01-01; "days": x is a plain day count (aligned studies). */
  xType: 'date' | 'days';
  xLabel?: string;
  panes: Pane[];
  /** Shaded spans across every pane (e.g. NBER recessions). */
  regions?: { x0: number; x1: number; label: string }[];
}

export interface HeatmapChart {
  kind: 'heatmap';
  rows: string[];
  cols: string[];
  values: (number | null)[][];
  format: ValueFormat;
}

export interface BarChart {
  kind: 'bars';
  categories: string[];
  series: { label: string; values: (number | null)[]; color?: ColorRole }[];
  format: ValueFormat;
  /** Paint each bar by this 0–1 value (risk scale). */
  colorBy?: number[];
}

export interface TableChart {
  kind: 'table';
  columns: { label: string; format: ValueFormat }[];
  rows: { label: string; values: (number | null)[] }[];
}

/**
 * A choropleth. Area ids are FIPS codes for US states ("06" = California) and
 * ISO 3166 numeric codes for countries ("620" = Portugal). Without `mid` the
 * scale is sequential (gray → one pole); with `mid` it diverges around it.
 * By default high values are red (bad); `higherIsBetter` makes them blue.
 * `legend` replaces the gradient with discrete swatches (e.g. 0/1 triggers).
 */
export interface MapChart {
  kind: 'map';
  map: 'us-states' | 'world';
  /** `group` is the region (continent, US census region) the reader can zoom into. */
  areas: { id: string; label: string; value: number | null; group?: string }[];
  format: ValueFormat;
  mid?: number;
  higherIsBetter?: boolean;
  legend?: { value: number; label: string }[];
  /** Day the values refer to (shown as "Dados até"). */
  date?: number;
  /** Other dates the reader can pick, oldest first; `values` follow the order of `areas`. */
  frames?: MapFrame[];
}

export interface MapFrame {
  date: number;
  label: string;
  values: (number | null)[];
}

export type Chart = TimeChart | HeatmapChart | BarChart | TableChart | MapChart;

export interface Stat {
  label: string;
  value: number | null;
  format: ValueFormat;
}

export interface MetricOutput {
  chart: Chart;
  stats?: Stat[];
  notes?: string[];
}

export interface MetricResult extends MetricOutput {
  slug: string;
  title: string;
  category: string;
  subcategory: string;
  description: string;
  asset: string | null;
  assets: { id: string; label: string; group: 'crypto' | 'tradfi' | 'us-state' }[];
  /** Last day with data in the main series. */
  asOf: number | null;
}
