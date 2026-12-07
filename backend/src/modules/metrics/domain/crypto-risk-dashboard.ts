import type { TimeChart } from './chart-spec';
import { line } from './definitions/helpers';
import { RISK_AXIS } from './definitions/risk-charts';
import type { MetricContext } from './definitions/types';
import { last, TS } from './math/time-series';
import { aggregateRisk, RISK_INDICATORS, RiskIndicator } from './risk-models';

type Category = RiskIndicator['category'];
type CategoryMin = Record<Category, number>;
type IndicatorRisk = { ind: RiskIndicator; risk: TS };

/** What each indicator measures, in plain words (its tooltip; `method` says how it is turned into 0-1). */
const ABOUT: Record<string, string> = {
  'btc-risk': 'Onde está o preço do BTC entre a linha que passa pelos fundos de ciclo e a que passa pelos topos. Perto de 0 o preço está junto dos fundos históricos; perto de 1, junto dos topos.',
  'btc-regression': 'Quanto o preço do BTC se afasta da tendência de longo prazo (uma reta em escala logarítmica desde 2009).',
  'mcap-risk': 'O mesmo que o risco do preço, mas para a capitalização de todo o mercado crypto.',
  'mcap-regression': 'Quanto a capitalização total se afasta da sua tendência de longo prazo.',
  'cowen-corridor': 'Quanto o preço está acima ou abaixo da média das últimas 20 semanas. Muito acima costuma ser euforia; abaixo, pessimismo.',
  'sma-200w': 'Preço a dividir pela média das últimas 200 semanas (cerca de 4 anos, um ciclo inteiro). Historicamente os fundos tocaram nessa média.',
  'pi-cycle': 'Compara duas médias móveis do preço. Quando a mais rápida apanha a mais lenta, marcou quase todos os topos de ciclo.',
  'running-roi': 'Quanto o preço subiu ou desceu face a há um ano.',
  mvrv: 'Valor de mercado a dividir pelo valor realizado (cada moeda contada ao preço a que se moveu pela última vez). Acima de 1, quem tem BTC está em média a ganhar.',
  'mvrv-z': 'O MVRV medido em desvios-padrão: quão invulgarmente longe está o preço do custo médio dos investidores.',
  puell: 'Quanto os mineiros ganham por dia face à média do último ano. Alto quando o preço dispara; baixo quando minerar quase não compensa.',
  fees: 'Quanto se paga em comissões para usar a rede. Sobe quando há muita procura para transacionar.',
  mctc: 'Valor de mercado a dividir por tudo o que já foi pago aos mineiros. Mede quanto o mercado paga acima do custo de segurança da rede.',
  nupl: 'Parte do valor de mercado que é lucro por realizar dos investidores.',
  'fear-greed': 'Índice de sentimento do mercado crypto, de medo extremo (0) a ganância extrema (100).',
  wikipedia: 'Visitas à página da Bitcoin na Wikipedia. Disparam quando o público em geral descobre o tema, perto dos topos.',
};

export interface RiskDashboard {
  asOf: number | null;
  summary: number | null;
  categories: { id: Category; label: string; value: number | null; min: number }[];
  indicators: { id: string; title: string; category: Category; weight: number; about: string; method: string; value: number | null; asOf: number | null }[];
  chart: TimeChart;
}

export interface RiskHistory {
  /** Days since 1970-01-01, one per day from the first indicator value to the last. */
  t: number[];
  /** BTC price on each day (null where missing). */
  price: (number | null)[];
  categoryMin: CategoryMin;
  indicators: { id: string; title: string; category: Category; weight: number; v: (number | null)[] }[];
}

const CATEGORY_LABELS: Record<Category, string> = { price: 'Preço', onchain: 'On-chain', social: 'Social' };

/** Indicators run one after the other: they share the series cache. */
async function computeIndicators(ctx: MetricContext): Promise<IndicatorRisk[]> {
  const items: IndicatorRisk[] = [];
  for (const ind of RISK_INDICATORS) items.push({ ind, risk: await ind.compute(ctx) });
  return items;
}

/** The Crypto Indicator Risk dashboard: every indicator's risk today, category averages and their history. */
export async function cryptoRiskDashboard(ctx: MetricContext, categoryMin: CategoryMin): Promise<RiskDashboard> {
  const items = await computeIndicators(ctx);
  const { categories, summary } = aggregateRisk(items);
  const price = await ctx.price('btc');
  return {
    asOf: last(summary)?.t ?? null,
    summary: last(summary)?.v ?? null,
    categories: categorySummaries(categories, categoryMin),
    indicators: items.map(indicatorSummary),
    chart: dashboardChart(price, summary, categories),
  };
}

function categorySummaries(categories: Record<Category, TS>, categoryMin: CategoryMin): RiskDashboard['categories'] {
  return (Object.keys(CATEGORY_LABELS) as Category[]).map((id) => ({
    id,
    label: CATEGORY_LABELS[id],
    value: last(categories[id])?.v ?? null,
    min: categoryMin[id],
  }));
}

function indicatorSummary({ ind, risk }: IndicatorRisk): RiskDashboard['indicators'][number] {
  const latest = last(risk);
  return { id: ind.id, title: ind.title, category: ind.category, weight: ind.weight, about: ABOUT[ind.id] ?? '', method: ind.method, value: latest?.v ?? null, asOf: latest?.t ?? null };
}

/** BTC price on a log left axis and the risk 0–1 on the right, in one plot (categories start hidden). */
function dashboardChart(price: TS, summary: TS, categories: Record<Category, TS>): TimeChart {
  return {
    kind: 'time',
    xType: 'date',
    panes: [
      {
        height: 1,
        yScale: 'log',
        format: 'usd',
        yLabel: 'Preço BTC (USD)',
        right: RISK_AXIS,
        series: [
          line('Preço BTC', price, { color: 's1', width: 1.5 }),
          line('Risco agregado', summary, { color: 's8', width: 1.5, axis: 'right' }),
          line('Risco do preço', categories.price, { color: 's3', hidden: true, axis: 'right' }),
          line('Risco on-chain', categories.onchain, { color: 's7', hidden: true, axis: 'right' }),
          line('Risco social', categories.social, { color: 's4', hidden: true, axis: 'right' }),
        ],
        hlines: [{ y: 0.5, axis: 'right' }],
      },
    ],
  };
}

const round4 = (x: number) => (Number.isFinite(x) ? Math.round(x * 1e4) / 1e4 : null);
const round6Sig = (x: number) => (Number.isFinite(x) ? Number(x.toPrecision(6)) : null);

/**
 * Every indicator's risk history on one daily grid, so the client can
 * re-aggregate any selection of indicators (toggles, moving average,
 * re-normalisation) without another request.
 */
export async function cryptoRiskHistory(ctx: MetricContext, categoryMin: CategoryMin): Promise<RiskHistory> {
  const items = await computeIndicators(ctx);
  const span = finiteSpan(items.map((i) => i.risk));
  if (!span) return { t: [], price: [], categoryMin, indicators: [] };
  const t = Array.from({ length: span.last - span.first + 1 }, (_, i) => span.first + i);
  const price = await ctx.price('btc');
  return {
    t,
    price: onGrid(price, t, round6Sig),
    categoryMin,
    indicators: items.map(({ ind, risk }) => ({ id: ind.id, title: ind.title, category: ind.category, weight: ind.weight, v: onGrid(risk, t, round4) })),
  };
}

/** First and last day with a finite value in any of the series. */
function finiteSpan(series: TS[]): { first: number; last: number } | null {
  let first = Infinity;
  let lastDay = -Infinity;
  for (const s of series) {
    s.t.forEach((day, i) => {
      if (!Number.isFinite(s.v[i])) return;
      first = Math.min(first, day);
      lastDay = Math.max(lastDay, day);
    });
  }
  return Number.isFinite(first) ? { first, last: lastDay } : null;
}

/** Values placed on a contiguous daily grid (null where the series has none). */
function onGrid(s: TS, grid: number[], round: (x: number) => number | null): (number | null)[] {
  const out = new Array<number | null>(grid.length).fill(null);
  const first = grid[0];
  for (let i = 0; i < s.t.length; i++) {
    const k = s.t[i] - first;
    if (k >= 0 && k < grid.length) out[k] = round(s.v[i]);
  }
  return out;
}
