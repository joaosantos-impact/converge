/**
 * Macro Liquidity Risk (PLANO §4.4). Five monthly inputs since 2003, each
 * oriented so that a higher value means tighter liquidity, are standardised;
 * their first principal component is smoothed over 6 months and ranked against
 * its own history, giving a 0–1 risk (1 = tightest).
 */
import type { TimeChart } from './chart-spec';
import { riskColoredPrice } from './definitions/helpers';
import { recessionRegions } from './definitions/macro-helpers';
import type { MetricContext } from './definitions/types';
import { dayOf, toMonthly } from './math/calendar';
import { covariance, firstComponent, percentileRanks, zScores } from './math/statistics';
import { asOf, last, sma, TS } from './math/time-series';

const START = dayOf(2003);
const SMOOTH_MONTHS = 6;

interface LiquidityInput {
  id: string;
  label: string;
  /** What it is, in plain words (the tooltip). */
  about: string;
  read: (ctx: MetricContext) => Promise<TS>;
}

const monthlyMean = (id: string) => async (ctx: MetricContext) => toMonthly(await ctx.series(id), 'mean');
/** −(month-over-month % change): a shrinking balance sheet or money supply is tighter. */
const negativeGrowth = (id: string) => async (ctx: MetricContext) => {
  const m = toMonthly(await ctx.series(id), 'last');
  return { t: m.t, v: m.v.map((x, i) => (i > 0 && m.v[i - 1] > 0 ? -(x / m.v[i - 1] - 1) * 100 : NaN)) };
};

async function dollarIndex(ctx: MetricContext): Promise<TS> {
  const dxy = await monthlyMean('yahoo.dxy.close')(ctx);
  return dxy.t.length ? dxy : monthlyMean('fred.DTWEXBGS')(ctx);
}

export const LIQUIDITY_INPUTS: LiquidityInput[] = [
  { id: 'DFF', label: 'Taxa dos fed funds', about: 'O juro que o banco central americano (a Fed) define. Quando sobe, pedir dinheiro emprestado fica mais caro para toda a gente.', read: monthlyMean('fred.DFF') },
  { id: 'DGS2', label: 'Tesouro a 2 anos', about: 'O juro que o Estado americano paga para pedir dinheiro a 2 anos. Mostra onde o mercado acha que a Fed vai pôr os juros.', read: monthlyMean('fred.DGS2') },
  { id: 'DXY', label: 'Índice do dólar', about: 'O valor do dólar face às outras grandes moedas. Um dólar forte costuma ser mau para as ações e para as crypto.', read: dollarIndex },
  { id: 'WALCL', label: 'Balanço da Fed (−var. mensal)', about: 'Quanto dinheiro a Fed tem posto no sistema financeiro. Quando o reduz, há menos dinheiro a circular; por isso uma descida conta como mais risco.', read: negativeGrowth('fred.WALCL') },
  { id: 'M2SL', label: 'M2 (−var. mensal)', about: 'Todo o dinheiro em notas e depósitos nos EUA. Quando cresce pouco ou encolhe, há menos dinheiro para investir; por isso uma descida conta como mais risco.', read: negativeGrowth('fred.M2SL') },
];

export interface LiquidityDashboard {
  asOf: number | null;
  value: number | null;
  /** Share of the inputs' variance the component explains (0–1). */
  explained: number | null;
  loadings: { id: string; label: string; about: string; weight: number }[];
  chart: TimeChart;
}

export async function liquidityDashboard(ctx: MetricContext): Promise<LiquidityDashboard> {
  const inputs = await Promise.all(LIQUIDITY_INPUTS.map((i) => i.read(ctx)));
  const { months, matrix } = completeMonths(inputs);
  const pc = principalComponent(matrix);
  const factor = sma({ t: months, v: pc.scores }, SMOOTH_MONTHS);
  const risk: TS = { t: months, v: percentileRanks(factor.v) };
  return {
    asOf: last(risk)?.t ?? null,
    value: last(risk)?.v ?? null,
    explained: pc.explained,
    loadings: LIQUIDITY_INPUTS.map((i, k) => ({ id: i.id, label: i.label, about: i.about, weight: pc.loadings[k] })),
    chart: await liquidityChart(ctx, risk),
  };
}

/** Months since 2003 where every input has a value, as standardised columns. */
function completeMonths(inputs: TS[]): { months: number[]; matrix: number[][] } {
  const grid = inputs[0].t.filter((d) => d >= START);
  const raw = grid.map((d) => inputs.map((s) => asOf(s, d)));
  const rows = raw.map((r, i) => ({ d: grid[i], r })).filter(({ d, r }) => r.every(Number.isFinite) && inputs.every((s) => (s.t[s.t.length - 1] ?? -1) >= d - 31));
  const columns = inputs.map((_, k) => zScores(rows.map(({ r }) => r[k])));
  return { months: rows.map(({ d }) => d), matrix: rows.map((_, i) => columns.map((c) => c[i])) };
}

/** First principal component, signed so that tighter inputs raise the score. */
function principalComponent(matrix: number[][]): { scores: number[]; loadings: number[]; explained: number } {
  if (matrix.length < 3) return { scores: [], loadings: LIQUIDITY_INPUTS.map(() => NaN), explained: NaN };
  const cov = covariance(matrix);
  const { vector, value } = firstComponent(cov);
  const sign = vector.reduce((a, b) => a + b, 0) >= 0 ? 1 : -1;
  const loadings = vector.map((x) => x * sign);
  const trace = cov.reduce((s, row, i) => s + row[i], 0);
  return { scores: matrix.map((r) => r.reduce((s, x, j) => s + x * loadings[j], 0)), loadings, explained: trace > 0 ? value / trace : NaN };
}

async function liquidityChart(ctx: MetricContext, risk: TS): Promise<TimeChart> {
  const regions = (await recessionRegions(ctx)).filter((r) => r.x1 >= START);
  return {
    kind: 'time',
    xType: 'date',
    regions,
    panes: [{ height: 1, yScale: 'linear', format: 'risk', yDomain: [0, 1], hlines: [{ y: 0.5 }], series: [riskColoredPrice('Risco de liquidez', risk, risk)] }],
  };
}
