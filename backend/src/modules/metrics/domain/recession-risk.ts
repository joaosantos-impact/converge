/**
 * Macro Recession Risk (PLANO §4.3). For each indicator, two normal
 * distributions are fitted since 1947: one to its values in NBER recession
 * months, one to expansion months. The posterior P(recession | value), with
 * the share of recession months as the prior, is rescaled 0–1 over the
 * indicator's history. Categories average their indicators; the summary is a
 * weighted average of the categories.
 */
import type { TimeChart } from './chart-spec';
import { line, riskColoredPrice } from './definitions/helpers';
import { recessionRegions } from './definitions/macro-helpers';
import type { MetricContext } from './definitions/types';
import { dayOf, toMonthly } from './math/calendar';
import { clipSigma, minMax, normalPdf, std } from './math/statistics';
import { asOf, last, lowerBound, mean, TS, zip } from './math/time-series';

export type RecessionCategory = 'employment' | 'income' | 'production' | 'rates';
type Change = 'pct' | 'diff' | 'level';
/** Unit of an indicator's own level, where the level means something to a reader (a rate, hours). */
export type ReadingUnit = '%' | 'p.p.' | 'h';

export interface Indicator {
  id: string;
  title: string;
  category: RecessionCategory;
  change: Change;
  /** Points between the value and the one it is compared with (3 months, or 1 quarter). */
  lag: number;
  unit?: ReadingUnit;
}

const I = (id: string, title: string, category: RecessionCategory, change: Change, lag = 3, unit?: ReadingUnit): Indicator => ({ id, title, category, change, lag, unit });

export const RECESSION_INDICATORS: Indicator[] = [
  I('PAYEMS', 'Emprego não agrícola (var. 3 meses)', 'employment', 'pct'),
  I('UNRATE', 'Taxa de desemprego (var. 3 meses)', 'employment', 'diff', 3, '%'),
  I('ICSA', 'Pedidos iniciais de subsídio (var. 3 meses)', 'employment', 'pct'),
  I('CCSA', 'Pedidos continuados de subsídio (var. 3 meses)', 'employment', 'pct'),
  I('AWHMAN', 'Horas semanais na indústria (var. 3 meses)', 'employment', 'diff', 3, 'h'),
  I('GDPC1', 'PIB real (var. trimestral)', 'income', 'pct', 1),
  I('W875RX1', 'Rendimento real sem transferências (var. 3 meses)', 'income', 'pct'),
  I('INDPRO', 'Produção industrial (var. 3 meses)', 'production', 'pct'),
  I('CMRMTSPL', 'Vendas reais da indústria e comércio (var. 3 meses)', 'production', 'pct'),
  I('T10Y3M', 'Spread 10 anos − 3 meses', 'rates', 'level', 0, 'p.p.'),
  I('T10Y2Y', 'Spread 10 anos − 2 anos', 'rates', 'level', 0, 'p.p.'),
];

/** One-sentence explanation of each indicator, shown in its tooltip. */
const ABOUT: Record<string, string> = {
  PAYEMS: 'Quantas pessoas têm emprego nos EUA (fora da agricultura). Quando começa a cair, as empresas estão a despedir.',
  UNRATE: 'Percentagem de pessoas que procuram trabalho e não encontram. Quando sobe depressa em poucos meses, quase sempre veio uma recessão.',
  ICSA: 'Quantas pessoas pedem subsídio de desemprego pela primeira vez, por semana. É dos primeiros sinais de despedimentos.',
  CCSA: 'Quantas pessoas continuam a receber subsídio de desemprego. Sobe quando quem perde o emprego demora a encontrar outro.',
  AWHMAN: 'Quantas horas por semana trabalham as pessoas nas fábricas. As empresas costumam cortar horas antes de despedir.',
  GDPC1: 'O valor de tudo o que o país produz, sem o efeito da inflação. É a medida mais completa da economia, mas só sai de 3 em 3 meses e com atraso.',
  W875RX1: 'Quanto as famílias ganham, sem a inflação e sem contar com apoios do Estado. Quando cai, as famílias gastam menos.',
  INDPRO: 'Quanto produzem as fábricas, as minas e as empresas de energia. Reage depressa quando as encomendas caem.',
  CMRMTSPL: 'Quanto vendem as fábricas, os grossistas e as lojas, sem a inflação. Mostra se as pessoas e as empresas estão a comprar menos.',
  T10Y3M: 'Diferença entre o juro a 10 anos e o juro a 3 meses. Normalmente o de 10 anos é maior; quando fica abaixo, veio quase sempre uma recessão meses depois.',
  T10Y2Y: 'Diferença entre o juro a 10 anos e o juro a 2 anos. O mesmo sinal que o anterior, medido de outra forma.',
  BAMLH0A0HYM2: 'Quanto juro a mais pagam as empresas com mais risco face ao Estado americano. Sobe quando os investidores têm medo de que as empresas não paguem.',
  BAMLH0A3HYC: 'O mesmo, mas só para as empresas com mais risco de todas. É o primeiro a subir quando o crédito fica difícil.',
  BAMLC0A0CM: 'Quanto juro a mais pagam as empresas mais sólidas face ao Estado americano.',
};

export const RECESSION_CATEGORIES: { id: RecessionCategory; label: string; weight: number }[] = [
  { id: 'employment', label: 'Emprego', weight: 1 },
  { id: 'income', label: 'Rendimento e produto', weight: 1 },
  { id: 'production', label: 'Produção e empresas', weight: 1 },
  { id: 'rates', label: 'Taxas de juro', weight: 0.2 },
];

export const CREDIT_SPREADS: { id: string; title: string }[] = [
  { id: 'BAMLH0A0HYM2', title: 'Spread high yield (ICE BofA)' },
  { id: 'BAMLH0A3HYC', title: 'Spread CCC e inferior (ICE BofA)' },
  { id: 'BAMLC0A0CM', title: 'Spread investment grade (ICE BofA)' },
];

const FIT_FROM = dayOf(1947);
/** A quarterly value still counts for this long when averaging a month. */
const STALE_DAYS = 130;

/**
 * What an indicator reads today, next to its risk: its level where that means something
 * (the unemployment rate in %, a spread in p.p.) and the change the risk is measured on.
 */
export interface Reading {
  level: number | null;
  levelUnit: ReadingUnit | null;
  change: number | null;
  changeUnit: ReadingUnit | null;
  /** The window of the change, in words ("em 3 meses"). */
  period: string | null;
}

export interface RecessionDashboard {
  asOf: number | null;
  summary: number | null;
  categories: { id: RecessionCategory; label: string; weight: number; value: number | null }[];
  indicators: { id: string; title: string; about: string; category: RecessionCategory; value: number | null; asOf: number | null; reading: Reading }[];
  credit: { id: string; title: string; about: string; value: number | null; asOf: number | null }[];
  chart: TimeChart;
}

export interface RecessionRisks {
  /** Per indicator: its monthly level, the change the risk is fitted on, and the risk. */
  risks: { ind: Indicator; level: TS; change: TS; risk: TS }[];
  byCategory: Map<RecessionCategory, TS>;
  summary: TS;
}

/** Every indicator's recession risk, the category averages and the weighted summary, monthly. */
export async function recessionRisks(ctx: MetricContext): Promise<RecessionRisks> {
  const usrec = await ctx.series('fred.USREC');
  const risks = await Promise.all(
    RECESSION_INDICATORS.map(async (ind) => {
      const level = await monthly(ctx, ind.id);
      const change = transform(level, ind);
      return { ind, level, change, risk: indicatorRisk(change, usrec) };
    }),
  );
  const months = monthsUntil(Math.max(...risks.map((r) => last(r.risk)?.t ?? -Infinity)));
  const byCategory = new Map(RECESSION_CATEGORIES.map((c) => [c.id, categoryRisk(risks.filter((r) => r.ind.category === c.id).map((r) => r.risk), months)]));
  return { risks, byCategory, summary: weightedSummary(byCategory, months) };
}

export async function recessionDashboard(ctx: MetricContext): Promise<RecessionDashboard> {
  const { risks, byCategory, summary } = await recessionRisks(ctx);
  return {
    asOf: last(summary)?.t ?? null,
    summary: last(summary)?.v ?? null,
    categories: RECESSION_CATEGORIES.map((c) => ({ ...c, value: last(byCategory.get(c.id)!)?.v ?? null })),
    indicators: risks.map(({ ind, level, change, risk }) => ({
      id: ind.id,
      title: ind.title,
      about: ABOUT[ind.id] ?? '',
      category: ind.category,
      value: last(risk)?.v ?? null,
      asOf: last(risk)?.t ?? null,
      reading: readingOf(ind, level, change),
    })),
    credit: await creditSpreads(ctx),
    chart: await recessionChart(ctx, summary, byCategory),
  };
}

/**
 * Moody's Baa corporate yield minus the 10-year Treasury, monthly: the mean of the
 * daily series from 1986, and Baa − GS10 (both monthly) before it, back to 1953.
 */
export async function baaSpread(ctx: MetricContext): Promise<TS> {
  const daily = toMonthly(await ctx.series('fred.BAA10Y'), 'mean');
  const older = zip(await ctx.series('fred.BAA'), await ctx.series('fred.GS10'), (a, b) => a - b);
  const start = daily.t[0] ?? Infinity;
  const before = older.t.map((d) => d < start);
  return { t: [...older.t.filter((_, i) => before[i]), ...daily.t], v: [...older.v.filter((_, i) => before[i]), ...daily.v] };
}

/** Credit spread risk: P(recession | Baa spread level), fitted like the other indicators and rescaled 0–1. */
export async function creditSpreadRisk(ctx: MetricContext): Promise<{ spread: TS; risk: TS }> {
  const spread = await baaSpread(ctx);
  return { spread, risk: indicatorRisk(spread, await ctx.series('fred.USREC')) };
}

/** The level (when it has a unit a reader knows) and the latest change, in the change's own unit. */
export function readingOf(ind: Indicator, level: TS, change: TS): Reading {
  const lastFinite = (s: TS) => [...s.v].reverse().find((v) => Number.isFinite(v)) ?? null;
  if (ind.change === 'level') return { level: lastFinite(level), levelUnit: ind.unit ?? null, change: null, changeUnit: null, period: null };
  const changeUnit: ReadingUnit | null = ind.change === 'pct' ? '%' : ind.unit === '%' ? 'p.p.' : (ind.unit ?? null);
  return {
    level: ind.unit ? lastFinite(level) : null,
    levelUnit: ind.unit ?? null,
    change: lastFinite(change),
    changeUnit,
    period: ind.lag === 1 ? 'no último trimestre' : `em ${ind.lag} meses`,
  };
}

async function monthly(ctx: MetricContext, id: string): Promise<TS> {
  return toMonthly(await ctx.series(`fred.${id}`), 'mean');
}

function transform(s: TS, ind: Indicator): TS {
  if (ind.change === 'level') return s;
  const v = s.v.map((x, i) => {
    const prev = s.v[i - ind.lag];
    if (i < ind.lag || !Number.isFinite(prev)) return NaN;
    return ind.change === 'pct' ? (prev !== 0 ? (x / prev - 1) * 100 : NaN) : x - prev;
  });
  return { t: s.t, v };
}

/** Posterior probability of recession for each value, rescaled 0–1 over the history. */
export function indicatorRisk(x: TS, usrec: TS): TS {
  const keep = x.t.map((d, i) => d >= FIT_FROM && Number.isFinite(x.v[i]));
  const t = x.t.filter((_, i) => keep[i]);
  const v = clipSigma(x.v.filter((_, i) => keep[i]));
  const inRecession = t.map((d) => asOf(usrec, d) >= 1);
  const rec = v.filter((_, i) => inRecession[i]);
  const exp = v.filter((_, i) => !inRecession[i]);
  if (rec.length < 3 || exp.length < 3) return { t: [], v: [] };
  const prior = rec.length / v.length;
  const [mr, sr, me, se] = [mean(rec), std(rec), mean(exp), std(exp)];
  const posterior = v.map((y) => {
    const a = prior * normalPdf(y, mr, sr);
    const b = (1 - prior) * normalPdf(y, me, se);
    return a + b > 0 ? a / (a + b) : NaN;
  });
  return { t, v: minMax(posterior) };
}

/** Mean of the indicators that have a recent value on each month. */
function categoryRisk(risks: TS[], months: number[]): TS {
  return { t: months, v: months.map((d) => mean(risks.map((r) => freshAsOf(r, d)))) };
}

function freshAsOf(s: TS, day: number): number {
  const i = lowerBound(s.t, day + 1) - 1;
  return i >= 0 && day - s.t[i] <= STALE_DAYS ? s.v[i] : NaN;
}

/** First day of every month from 1947 to the month of `end`. */
function monthsUntil(end: number): number[] {
  const out: number[] = [];
  for (let y = 1947; ; y++) {
    for (let m = 0; m < 12; m++) {
      const d = dayOf(y, m);
      if (d > end) return out;
      out.push(d);
    }
  }
}

function weightedSummary(byCategory: Map<RecessionCategory, TS>, months: number[]): TS {
  const v = months.map((_, i) => {
    let sum = 0;
    let weight = 0;
    for (const c of RECESSION_CATEGORIES) {
      const x = byCategory.get(c.id)!.v[i];
      if (!Number.isFinite(x)) continue;
      sum += x * c.weight;
      weight += c.weight;
    }
    return weight >= 2 ? sum / weight : NaN;
  });
  return { t: months, v };
}

async function creditSpreads(ctx: MetricContext): Promise<RecessionDashboard['credit']> {
  return Promise.all(CREDIT_SPREADS.map(async ({ id, title }) => {
    const l = last(await ctx.series(`fred.${id}`));
    return { id, title, about: ABOUT[id] ?? '', value: l?.v ?? null, asOf: l?.t ?? null };
  }));
}

async function recessionChart(ctx: MetricContext, summary: TS, byCategory: Map<RecessionCategory, TS>): Promise<TimeChart> {
  const colors = ['s1', 's2', 's3', 's4'] as const;
  return {
    kind: 'time',
    xType: 'date',
    regions: await recessionRegions(ctx),
    panes: [
      {
        height: 1,
        yScale: 'linear',
        format: 'risk',
        yDomain: [0, 1],
        hlines: [{ y: 0.5 }],
        series: [
          riskColoredPrice('Risco agregado', summary, summary),
          ...RECESSION_CATEGORIES.map((c, i) => line(c.label, byCategory.get(c.id)!, { color: colors[i], hidden: true })),
        ],
      },
    ],
  };
}
