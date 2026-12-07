import type { TimeChart } from './chart-spec';
import { line } from './definitions/helpers';
import { RISK_AXIS } from './definitions/risk-charts';
import type { MetricContext } from './definitions/types';
import { last, TS } from './math/time-series';
import { aggregateRisk, RISK_INDICATORS, RiskIndicator } from './risk-models';

type Category = RiskIndicator['category'];
type CategoryMin = Record<Category, number>;
type IndicatorRisk = { ind: RiskIndicator; risk: TS };

/**
 * Each indicator in plain words, for its tooltip: what it looks at, and what 0 and 1 mean.
 * (`method` keeps the technical recipe.)
 */
const ABOUT: Record<string, { about: string; scale: string }> = {
  'btc-risk': { about: 'Compara o preço do BTC com os preços dos fundos e dos topos dos ciclos anteriores.', scale: '0 = tão barato como nos fundos; 1 = tão caro como nos topos.' },
  'btc-regression': { about: 'O BTC tem subido ao longo dos anos com uma tendência bastante regular. Isto mede se o preço está acima ou abaixo dessa tendência.', scale: '0 = muito abaixo da tendência; 1 = muito acima.' },
  'mcap-risk': { about: 'O mesmo que o risco do preço, mas para o valor de todo o mercado crypto junto.', scale: '0 = tão barato como nos fundos; 1 = tão caro como nos topos.' },
  'mcap-regression': { about: 'Se o valor de todo o mercado crypto está acima ou abaixo da sua tendência de longo prazo.', scale: '0 = muito abaixo da tendência; 1 = muito acima.' },
  'cowen-corridor': { about: 'Quanto o preço está acima ou abaixo da média dos últimos 5 meses. Subidas muito rápidas costumam acabar em correção.', scale: '0 = bem abaixo da média; 1 = muito acima, como nos topos.' },
  'sma-200w': { about: 'Compara o preço com a média dos últimos 4 anos (um ciclo inteiro). Nos fundos de ciclo o preço chegou sempre perto dessa média.', scale: '0 = junto da média de 4 anos; 1 = muito acima, como nos topos.' },
  'pi-cycle': { about: 'Compara duas médias do preço, uma rápida e uma lenta. Quando a rápida alcança a lenta, foi quase sempre um topo de ciclo.', scale: '0 = médias muito afastadas; 1 = a rápida alcançou a lenta.' },
  'running-roi': { about: 'Quanto o preço subiu ou desceu face a há um ano.', scale: '0 = a cair face a há um ano; 1 = a subir tanto como nos topos.' },
  mvrv: { about: 'Compara o preço de hoje com o preço médio a que os investidores compraram. Mostra se, em média, estão a ganhar ou a perder.', scale: '0 = a maioria está a perder; 1 = lucros enormes, como nos topos.' },
  'mvrv-z': { about: 'Igual ao MVRV, mas ajustado ao tamanho do mercado em cada altura, para comparar ciclos diferentes.', scale: '0 = preço perto do que os investidores pagaram; 1 = muito acima.' },
  puell: { about: 'Quanto os mineiros ganham por dia face ao último ano. Quando ganham muito pouco, costuma ser um fundo; quando ganham muito, um topo.', scale: '0 = mineiros a ganhar muito pouco; 1 = a ganhar muito.' },
  fees: { about: 'Quanto se paga para fazer transações na rede. Sobe quando muita gente quer usar a rede ao mesmo tempo.', scale: '0 = comissões baixas; 1 = tão altas como em 2017.' },
  mctc: { about: 'Compara o valor do BTC com tudo o que já foi pago aos mineiros para proteger a rede.', scale: '0 = valor perto do que custou; 1 = muito acima, como nos topos.' },
  nupl: { about: 'Que parte do valor do BTC é lucro que os investidores ainda não venderam.', scale: '0 = a maioria em perda; 1 = quase tudo é lucro.' },
  'fear-greed': { about: 'Índice do sentimento do mercado crypto: medo ou ganância. Aqui usa-se a média dos últimos 3 meses.', scale: '0 = medo extremo; 1 = ganância extrema.' },
  wikipedia: { about: 'Visitas à página da Bitcoin na Wikipedia. Disparam quando o público em geral começa a interessar-se, normalmente perto dos topos.', scale: '0 = pouco interesse; 1 = interesse muito acima do normal.' },
};

export interface RiskDashboard {
  asOf: number | null;
  summary: number | null;
  categories: { id: Category; label: string; value: number | null; min: number }[];
  indicators: { id: string; title: string; category: Category; weight: number; about: string; scale: string; method: string; value: number | null; asOf: number | null }[];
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
  return { id: ind.id, title: ind.title, category: ind.category, weight: ind.weight, about: ABOUT[ind.id]?.about ?? '', scale: ABOUT[ind.id]?.scale ?? '', method: ind.method, value: latest?.v ?? null, asOf: latest?.t ?? null };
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
