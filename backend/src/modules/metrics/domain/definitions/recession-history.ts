import type { BarChart, MetricOutput, TableChart } from '../chart-spec';
import { belowZeroEpisodes, maxDrawdown, returnOver } from '../math/events';
import { asOf, last, lowerBound, quantile, TS } from '../math/time-series';
import { monthLabel } from './helpers';
import { recessionPeriods } from './macro-helpers';
import type { MetricContext, MetricDef } from './types';

const MBF = 'Moeda, banca e finanças';
/** A recession more than this long after the event is not counted as following it. */
const HORIZON_DAYS = 4 * 365;
const CURVE_NOTE = 'Spread 10 anos − 3 meses (FRED T10Y3M, desde 1982). Uma inversão é um período de pelo menos 5 dias com o spread abaixo de zero; inversões a menos de 6 meses umas das outras contam como um só episódio, que acaba (desinversão) no último regresso a terreno positivo. Recessões: datas do NBER.';

type Period = { start: number; end: number };

const nextRecession = (day: number, recessions: Period[]) => recessions.find((r) => r.start >= day - 31 && r.start - day <= HORIZON_DAYS);
const daysTo = (day: number, recessions: Period[]) => {
  const r = nextRecession(day, recessions);
  return r ? Math.max(0, r.start - day) : null;
};

async function curveEvents(ctx: MetricContext) {
  const spread = await ctx.series('fred.T10Y3M');
  return { spread, episodes: belowZeroEpisodes(spread), recessions: await recessionPeriods(ctx) };
}

const finiteOnly = (values: (number | null)[]) => values.filter((v): v is number => v !== null && Number.isFinite(v));

async function daysAfterInversion(ctx: MetricContext): Promise<MetricOutput> {
  const { spread, episodes, recessions } = await curveEvents(ctx);
  const inversions = episodes.map((e) => e.start);
  const toRecession = inversions.map((d) => daysTo(d, recessions));
  const inverted = episodes.map((e) => e.daysBelow);
  const chart: BarChart = {
    kind: 'bars',
    categories: inversions.map(monthLabel),
    series: [{ label: 'Dias até à recessão', values: toRecession, color: 's8' }, { label: 'Dias com a curva invertida', values: inverted, color: 's1' }],
    format: 'num',
  };
  const lastDay = last(spread)?.t ?? 0;
  const stats = [
    { label: 'Dias desde a última inversão', value: inversions.length ? lastDay - inversions[inversions.length - 1] : null, format: 'num' as const },
    { label: 'Mediana até à recessão', value: quantile(finiteOnly(toRecession), 0.5), format: 'num' as const },
  ];
  return { chart, stats, notes: ['Sem barra vermelha: nenhuma recessão nos 4 anos seguintes (ou ainda em aberto).'] };
}

async function daysAfterUninversion(ctx: MetricContext): Promise<MetricOutput> {
  const { spread, episodes, recessions } = await curveEvents(ctx);
  const uninversions = episodes.map((e) => e.end).filter((d): d is number => d !== null);
  const toRecession = uninversions.map((d) => daysTo(d, recessions));
  const chart: BarChart = { kind: 'bars', categories: uninversions.map(monthLabel), series: [{ label: 'Dias até à recessão', values: toRecession, color: 's8' }], format: 'num' };
  const lastDay = last(spread)?.t ?? 0;
  const stats = [
    { label: 'Dias desde a última desinversão', value: uninversions.length ? lastDay - uninversions[uninversions.length - 1] : null, format: 'num' as const },
    { label: 'Mediana até à recessão', value: quantile(finiteOnly(toRecession), 0.5), format: 'num' as const },
  ];
  return { chart, stats, notes: ['Recessões que começaram até um mês antes da desinversão contam como 0 dias.'] };
}

interface RecessionInputs {
  ur: TS;
  gdp: TS;
  spx: TS;
}

/** Peak-to-trough fall of quarterly real GDP around the recession, in %. */
function gdpDecline(gdp: TS, r: Period): number {
  const i0 = lowerBound(gdp.t, r.start - 365);
  const i1 = lowerBound(gdp.t, r.end + 120);
  let peak = -Infinity;
  let fall = 0;
  for (let i = i0; i < i1; i++) {
    peak = Math.max(peak, gdp.v[i]);
    fall = Math.min(fall, (gdp.v[i] / peak - 1) * 100);
  }
  return i1 > i0 ? fall : NaN;
}

/** Highest unemployment rate up to 18 months after the end, minus the rate when it started. */
function unemploymentRise(ur: TS, r: Period): number {
  const i0 = lowerBound(ur.t, r.start);
  const i1 = lowerBound(ur.t, r.end + 548);
  let high = -Infinity;
  for (let i = i0; i < i1; i++) high = Math.max(high, ur.v[i]);
  return i1 > i0 ? high - asOf(ur, r.start) : NaN;
}

function recessionRow(x: RecessionInputs, r: Period): { label: string; values: (number | null)[] } {
  const ok = (v: number) => (Number.isFinite(v) ? v : null);
  const months = Math.round((r.end - r.start) / 30.44); // end is the last day of the last recession month
  return {
    label: `${monthLabel(r.start)} – ${monthLabel(r.end)}`,
    values: [months, ok(unemploymentRise(x.ur, r)), ok(gdpDecline(x.gdp, r)), ok(maxDrawdown(x.spx, r.start - 365, r.end)), ok(returnOver(x.spx, r.start, r.end - r.start))],
  };
}

async function pastRecessionStatistics(ctx: MetricContext): Promise<MetricOutput> {
  const [ur, gdp, spx, periods] = await Promise.all([ctx.series('fred.UNRATE'), ctx.series('fred.GDPC1'), ctx.price('gspc'), recessionPeriods(ctx)]);
  const rows = periods.filter((r) => r.start >= Date.UTC(1948, 0, 1) / 864e5).map((r) => recessionRow({ ur, gdp, spx }, r));
  const median = rows[0]?.values.map((_, j) => quantile(finiteOnly(rows.map((row) => row.values[j])), 0.5)) ?? [];
  const chart: TableChart = {
    kind: 'table',
    columns: [
      { label: 'Meses', format: 'num' },
      { label: 'Subida do desemprego (p.p.)', format: 'num' },
      { label: 'Queda do PIB real', format: 'pct' },
      { label: 'Queda máx. do S&P 500', format: 'pct' },
      { label: 'S&P 500 do início ao fim', format: 'pct' },
    ],
    rows: [...rows.reverse(), { label: 'Mediana', values: median }],
  };
  return { chart, stats: [{ label: 'Recessões desde 1948', value: rows.length, format: 'num' }] };
}

export const recessionHistoryMetrics: MetricDef[] = [
  { slug: 'days-after-yield-curve-inversion', title: 'Dias depois da inversão da curva', category: MBF, subcategory: 'Taxas de juro', assets: 'none', description: `Para cada inversão da curva de rendimentos: quantos dias passaram até à recessão seguinte e quanto tempo a curva ficou invertida. ${CURVE_NOTE}`, compute: daysAfterInversion },
  { slug: 'days-after-yield-curve-uninversion', title: 'Dias depois da desinversão da curva', category: MBF, subcategory: 'Taxas de juro', assets: 'none', description: `Quando a curva volta a ficar positiva depois de invertida, a recessão costuma estar perto. Para cada desinversão, os dias até à recessão seguinte. ${CURVE_NOTE}`, compute: daysAfterUninversion },
  { slug: 'past-recession-statistics', title: 'Estatísticas das recessões passadas', category: MBF, subcategory: 'Recessões', assets: 'none', description: 'Cada recessão dos EUA desde 1948 (datas do NBER): duração, subida do desemprego até 18 meses depois do fim, queda do PIB real do pico ao mínimo, maior queda do S&P 500 (a partir do máximo do ano anterior ao início) e o retorno do S&P 500 entre o início e o fim.', compute: pastRecessionStatistics },
];
