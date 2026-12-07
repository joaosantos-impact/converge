'use client';

import { useQuery } from '@tanstack/react-query';

/* Mirror of backend/src/metrics/spec.ts — keep both in sync. */
export type ColorRole = 's1' | 's2' | 's3' | 's4' | 's5' | 's6' | 's7' | 's8' | 'ink' | 'ink2' | 'muted';
export type ValueFormat = 'usd' | 'eur' | 'pct' | 'num' | 'ratio' | 'risk' | 'compact' | 'multiple';

export interface Line {
  label: string;
  x: number[];
  y: number[];
  style: 'line' | 'area' | 'bars' | 'dots' | 'band';
  y2?: number[];
  color?: ColorRole;
  colorBy?: number[];
  scale?: [string, string];
  width?: number;
  dash?: boolean;
  hidden?: boolean;
  /** Plot against the pane's right axis (`Pane.right`) instead of the left one. */
  axis?: 'right';
}

export interface Pane {
  title?: string;
  height: number;
  yScale: 'log' | 'linear';
  format: ValueFormat;
  series: Line[];
  /** Name of the left axis, drawn above it (only when there is a right axis). */
  yLabel?: string;
  /** A second y axis on the right, for series with `axis: 'right'` (e.g. risk 0–1 over a log price). */
  right?: { yScale: 'log' | 'linear'; format: ValueFormat; yDomain?: [number, number]; label?: string };
  hlines?: { y: number; label?: string; axis?: 'right' }[];
  /**
   * Horizontal bands behind the series, from y0 to y1, shaded by `risk` on the
   * 0-1 risk scale. `label` is drawn at the right edge; `hint` joins the hover
   * value of the pane's series when it falls inside the band.
   */
  hbands?: { y0: number; y1: number; risk: number; label: string; hint?: string; axis?: 'right' }[];
  markers?: { x: number; label: string; tone: 'up' | 'down' | 'neutral' }[];
  yDomain?: [number, number];
}

export interface TimeChart {
  kind: 'time';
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
  frames?: { date: number; label: string; values: (number | null)[] }[];
}

export type Chart = TimeChart | HeatmapChart | BarChart | TableChart | MapChart;

export interface Stat {
  label: string;
  value: number | null;
  format: ValueFormat;
}

export interface MetricResult {
  slug: string;
  title: string;
  category: string;
  subcategory: string;
  description: string;
  asset: string | null;
  assets: { id: string; label: string; group: 'crypto' | 'tradfi' | 'us-state' }[];
  asOf: number | null;
  chart: Chart;
  stats?: Stat[];
  notes?: string[];
}

export interface MetricSummary {
  slug: string;
  title: string;
  category: string;
  subcategory: string;
  description: string;
  assets: string[];
}

/** A small summary of a metric's default view, for the index page (GET /api/metrics/previews). */
export interface MetricPreview {
  slug: string;
  shape: 'line' | 'bars' | 'grid' | 'none';
  values: (number | null)[];
  grid?: (number | null)[][];
  /** Risk (0-1) per point or bar, to colour it on the risk scale. */
  colors?: (number | null)[];
  domain?: [number, number];
  log?: boolean;
  headline: { value: number; format: ValueFormat; label?: string } | null;
  asOf: number | null;
}

export type RiskCategory = 'price' | 'onchain' | 'social';

export interface RiskDashboard {
  asOf: number | null;
  summary: number | null;
  categories: { id: RiskCategory; label: string; value: number | null; min: number }[];
  indicators: { id: string; title: string; category: RiskCategory; weight: number; about: string; scale: string; method: string; value: number | null; asOf: number | null }[];
  chart: TimeChart;
}

/** Every risk indicator's daily history on one grid (GET /api/metrics/dashboards/crypto-risk/history). */
export interface RiskHistory {
  t: number[];
  price: (number | null)[];
  categoryMin: Record<RiskCategory, number>;
  indicators: { id: string; title: string; category: RiskCategory; weight: number; v: (number | null)[] }[];
}

export type RecessionCategory = 'employment' | 'income' | 'production' | 'rates';

/** Macro recession risk (GET /api/metrics/dashboards/recession-risk). */
/** An indicator's own reading: its level where it has a known unit, and the change its risk is measured on. */
export interface Reading {
  level: number | null;
  levelUnit: ReadingUnit | null;
  change: number | null;
  changeUnit: ReadingUnit | null;
  period: string | null;
}
export type ReadingUnit = '%' | 'p.p.' | 'h';

/** "4,4%", "+0,3 p.p.", "−0,1 h": up to 2 decimals below 10, 1 above; changes carry their sign. */
export function formatReading(v: number | null, unit: ReadingUnit | null, signed = false): string {
  if (v === null || !Number.isFinite(v)) return '—';
  const digits = Math.abs(v) >= 10 ? 1 : 2;
  const r = Math.round(v * 10 ** digits) / 10 ** digits || 0;
  // Levels keep one decimal ("4,0%", not "4%"), as rates are usually quoted.
  const n = Math.abs(r).toLocaleString('pt-PT', { minimumFractionDigits: signed ? 0 : 1, maximumFractionDigits: digits });
  const sign = r < 0 ? '−' : signed && r > 0 ? '+' : '';
  return `${sign}${n}${unit === '%' ? '%' : unit ? ` ${unit}` : ''}`;
}

export interface RecessionDashboard {
  asOf: number | null;
  summary: number | null;
  categories: { id: RecessionCategory; label: string; weight: number; value: number | null }[];
  indicators: { id: string; title: string; about: string; category: RecessionCategory; value: number | null; asOf: number | null; reading?: Reading }[];
  /** Corporate bond spreads in percentage points (a separate card, outside the summary). */
  credit: { id: string; title: string; about: string; value: number | null; asOf: number | null }[];
  chart: TimeChart;
}

/** Macro liquidity risk (GET /api/metrics/dashboards/liquidity-risk). */
export interface LiquidityDashboard {
  asOf: number | null;
  value: number | null;
  explained: number | null;
  loadings: { id: string; label: string; about: string; weight: number }[];
  chart: TimeChart;
}

/* ─── API ─── */

export async function getJson<T>(url: string): Promise<T> {
  const res = await fetch(url, { credentials: 'include' });
  if (!res.ok) throw new Error(await errorMessage(res));
  const text = await res.text();
  if (text !== '') return JSON.parse(text) as T;
  // An empty 200 can sit in the browser cache from an old proxy bug (a 304 turned into an
  // empty 200), and revalidating keeps it: ask the server again past the cache.
  const fresh = await fetch(url, { credentials: 'include', cache: 'reload' });
  if (!fresh.ok) throw new Error(await errorMessage(fresh));
  return fresh.json() as Promise<T>;
}

async function errorMessage(res: Response): Promise<string> {
  try {
    const body = await res.json();
    if (body?.error || body?.message) return String(body.error ?? body.message);
  } catch {
    /* not JSON */
  }
  return `Erro ${res.status}`;
}

const STALE = 10 * 60 * 1000;
/**
 * Stale-while-revalidate: metric data changes once a day, so a cached answer is shown at
 * once and refreshed in the background when it is older than STALE (the API also sends
 * `stale-while-revalidate`, so a reload paints from the browser cache). No polling: the
 * app-wide 60 s refetch is for prices and balances.
 */
const METRIC_QUERY = { staleTime: STALE, refetchInterval: false } as const;

const metricUrl = (slug: string, asset?: string | null) => `/api/metrics/${encodeURIComponent(slug)}${asset ? `?asset=${encodeURIComponent(asset)}` : ''}`;

/** Query options shared by the hooks and by prefetching, so both hit the same cache entry. */
export const metricQueries = {
  catalog: () => ({ queryKey: ['metrics', 'catalog'], queryFn: () => getJson<MetricSummary[]>('/api/metrics'), staleTime: 5 * 60 * 1000, refetchInterval: false as const }),
  previews: () => ({ queryKey: ['metrics', 'previews'], queryFn: () => getJson<MetricPreview[]>('/api/metrics/previews'), ...METRIC_QUERY }),
  metric: (slug: string, asset?: string | null) => ({ queryKey: ['metrics', slug, asset ?? null], queryFn: () => getJson<MetricResult>(metricUrl(slug, asset)), ...METRIC_QUERY }),
  cryptoRisk: () => ({ queryKey: ['metrics', 'dashboards', 'crypto-risk'], queryFn: () => getJson<RiskDashboard>('/api/metrics/dashboards/crypto-risk'), ...METRIC_QUERY }),
  cryptoRiskHistory: () => ({ queryKey: ['metrics', 'dashboards', 'crypto-risk', 'history'], queryFn: () => getJson<RiskHistory>('/api/metrics/dashboards/crypto-risk/history'), ...METRIC_QUERY }),
  recessionRisk: () => ({ queryKey: ['metrics', 'dashboards', 'recession-risk'], queryFn: () => getJson<RecessionDashboard>('/api/metrics/dashboards/recession-risk'), ...METRIC_QUERY }),
  liquidityRisk: () => ({ queryKey: ['metrics', 'dashboards', 'liquidity-risk'], queryFn: () => getJson<LiquidityDashboard>('/api/metrics/dashboards/liquidity-risk'), ...METRIC_QUERY }),
};

export function useMetricsCatalog() {
  return useQuery(metricQueries.catalog());
}

export function useMetricPreviews() {
  return useQuery(metricQueries.previews());
}

export function useMetric(slug: string, asset?: string | null) {
  return useQuery({ ...metricQueries.metric(slug, asset), placeholderData: (prev) => (prev && prev.slug === slug ? prev : undefined) });
}

export function useCryptoRiskHistory() {
  return useQuery(metricQueries.cryptoRiskHistory());
}

export function useCryptoRisk() {
  return useQuery(metricQueries.cryptoRisk());
}

export function useRecessionRisk() {
  return useQuery(metricQueries.recessionRisk());
}

export function useLiquidityRisk() {
  return useQuery(metricQueries.liquidityRisk());
}

/* ─── Formatting ─── */

const DAY_MS = 86_400_000;

export function dayToDate(day: number): Date {
  return new Date(day * DAY_MS);
}

export function formatDay(day: number, opts: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short', year: 'numeric' }): string {
  return dayToDate(day).toLocaleDateString('pt-PT', { ...opts, timeZone: 'UTC' });
}

function compact(v: number, digits = 2): string {
  const a = Math.abs(v);
  const units: [number, string][] = [
    [1e12, ' B'],
    [1e9, ' mM'],
    [1e6, ' M'],
    [1e3, ' mil'],
  ];
  for (const [n, u] of units) if (a >= n) return (v / n).toLocaleString('pt-PT', { maximumFractionDigits: digits }) + u;
  return v.toLocaleString('pt-PT', { maximumFractionDigits: a < 1 ? 4 : digits });
}

/** Value formatter shared by axes, tooltips and stat tiles. `short` drops precision for axis ticks. */
export function formatValue(v: number | null | undefined, format: ValueFormat, short = false): string {
  if (v === null || v === undefined || !Number.isFinite(v)) return '—';
  switch (format) {
    case 'usd': {
      // The sign goes before the currency symbol: "-$404", not "$-404".
      const a = Math.abs(v);
      const sign = v < 0 ? '-' : '';
      if (a >= 1e6) return sign + '$' + compact(a, short ? 1 : 2);
      const digits = a >= 1000 ? 0 : a >= 1 ? 2 : a >= 0.01 ? 4 : 8;
      return sign + '$' + a.toLocaleString('pt-PT', { maximumFractionDigits: short ? Math.min(digits, a >= 10 ? 0 : digits) : digits });
    }
    case 'eur': {
      const a = Math.abs(v);
      const sign = v < 0 ? '-' : '';
      if (a >= 1e6) return sign + compact(a, short ? 1 : 2) + ' €';
      const digits = a >= 1000 ? 0 : a >= 1 ? 2 : a >= 0.01 ? 4 : 8;
      return sign + a.toLocaleString('pt-PT', { maximumFractionDigits: short ? Math.min(digits, a >= 10 ? 0 : digits) : digits }) + ' €';
    }
    case 'pct': {
      // Up to 2 decimals below 10% (3,75%), 1 below 100%, none above; trailing zeros dropped.
      const a = Math.abs(v);
      const d = short ? (a >= 10 ? 0 : 1) : a >= 100 ? 0 : a >= 10 ? 1 : 2;
      const r = Math.round(v * 10 ** d) / 10 ** d || 0; // avoid "-0%"
      return r.toLocaleString('pt-PT', { maximumFractionDigits: d }) + '%';
    }
    case 'risk':
      return v.toLocaleString('pt-PT', { minimumFractionDigits: short ? 1 : 2, maximumFractionDigits: short ? 1 : 2 });
    case 'multiple':
      return v.toLocaleString('pt-PT', { maximumFractionDigits: Math.abs(v) >= 10 ? 1 : short ? 2 : 3 }) + '×';
    case 'ratio':
      return v.toLocaleString('pt-PT', { maximumFractionDigits: short ? 2 : 3 });
    case 'compact':
      return compact(v, short ? 1 : 2);
    case 'num':
    default: {
      const a = Math.abs(v);
      if (a >= 1e5) return compact(v, short ? 1 : 2);
      return v.toLocaleString('pt-PT', { maximumFractionDigits: a >= 100 ? 0 : a >= 1 ? 2 : 4 });
    }
  }
}

/**
 * Labels for a set of axis ticks: short when that keeps them distinct, otherwise
 * with the precision needed (0,25% steps must not all read "0%" or repeat "3%, 3%").
 */
export function formatTicks(ticks: number[], format: ValueFormat): string[] {
  const distinct = (l: string[]) => new Set(l).size === l.length;
  const short = ticks.map((t) => formatValue(t, format, true));
  if (distinct(short)) return short;
  const full = ticks.map((t) => formatValue(t, format));
  return distinct(full) ? full : short;
}

/* ─── Catalog (all ITC charts, with our data status) ─── */

export type CatalogStatus = 'free' | 'key' | 'cheap' | 'partial' | 'accumulating' | 'unavailable';

export interface CatalogItem {
  slug: string;
  title: string;
  category: string;
  subcategory: string;
  universe: string;
  status: CatalogStatus;
}

export const STATUS_LABEL: Record<CatalogStatus, string> = {
  free: 'Em breve',
  key: 'Em breve (precisa de chave FRED)',
  cheap: 'Requer dados pagos (~8 $/mês)',
  partial: 'Em breve (aproximação)',
  accumulating: 'Em breve (histórico a acumular)',
  unavailable: 'Sem fonte de dados acessível',
};

/** The catalog's subcategories (English, from the source list) in Portuguese, for the metrics index. */
export const SUBCATEGORY_LABEL: Record<string, string> = {
  'GDP & GNP': 'PIB e PNB',
  Debt: 'Dívida',
  'Saving & Investment': 'Poupança e investimento',
  'Personal Income & Outlays': 'Rendimento e despesa das famílias',
  'Exchange Rates': 'Taxas de câmbio',
  'Monetary Data': 'Dados monetários',
  'Interest Rates': 'Taxas de juro',
  Banking: 'Banca',
  Recessions: 'Recessões',
  'Price Indices (CPI & PCE)': 'Índices de preços (CPI e PCE)',
  'Producer Price Indices (PPI)': 'Preços no produtor (PPI)',
  Inflation: 'Inflação',
  Commodities: 'Matérias-primas',
  'Unemployment Statistics': 'Desemprego',
  'Employment Statistics': 'Emprego',
  'Job Openings & Turnovers': 'Ofertas de emprego e rotação',
  Population: 'População',
  Sentiment: 'Sentimento',
  'Labor Indices': 'Índices do trabalho',
  'Income Distribution': 'Distribuição do rendimento',
  'Production Indices': 'Índices de produção',
  'Business Activity': 'Atividade empresarial',
  Sales: 'Vendas',
  'House Price Indices': 'Preços da habitação',
  'Housing Inventory': 'Casas à venda',
  Loans: 'Crédito',
  'Residential Sales': 'Vendas de casas',
  'Housing Starts': 'Construção nova',
  Other: 'Outros',
  'Political Regimes': 'Regimes políticos',
  'Presidential Cycles': 'Ciclos presidenciais',
  Congress: 'Congresso',
  'Macro Backdrop': 'Contexto macro',
  Risk: 'Risco',
  'Balance Sheet': 'Balanço',
  Basics: 'Básicos',
  Ratios: 'Rácios',
  'Return On Investment': 'Retorno (ROI)',
  Yields: 'Rendimentos',
  'Real Values': 'Valores reais',
  'Market Capitalization': 'Capitalização de mercado',
  'Logarithmic Regression': 'Regressão logarítmica',
  'Moving Averages': 'Médias móveis',
  Momentum: 'Momento',
  'Technical Analysis': 'Análise técnica',
  'Advances & Declines': 'Avanços e recuos',
  Supply: 'Oferta',
  Addresses: 'Endereços',
  Valuation: 'Avaliação',
  Transactions: 'Transações',
  Mining: 'Mineração',
  Exchanges: 'Exchanges',
  'Open Interest & Volume': 'Open interest e volume',
  'Futures Positioning': 'Posicionamento em futuros',
  'Google Trends': 'Google Trends',
  'App Stores': 'Lojas de apps',
  YouTube: 'YouTube',
  X: 'X',
  Wikipedia: 'Wikipedia',
  General: 'Geral',
  'Social Media': 'Redes sociais',
  'Recession Risk': 'Risco de recessão',
  'Credit Risk': 'Risco de crédito',
  'Social Risk': 'Risco social',
};

export const CATEGORY_LABEL: Record<string, string> = {
  Risk: 'Risco',
  'Price Metric': 'Preço',
  'On-Chain': 'On-chain',
  Derivatives: 'Derivados',
  'Social Media': 'Social',
  NFT: 'NFT',
  Fundamentals: 'Fundamentais',
  'Money, Banking & Finance': 'Moeda, banca e finanças',
  'National Income & Product': 'Rendimento e produto nacional',
  'People, Employment & Labor': 'Emprego e trabalho',
  Politics: 'Política',
  Prices: 'Preços e inflação',
  'Production & Business': 'Produção e empresas',
  'Real Estate': 'Imobiliário',
  'S&P Statistics': 'Estatísticas do S&P',
};
