import type { BarChart, TableChart } from '../chart-spec';
import { maxDrawdown } from '../math/events';
import { cummax, mean, zip } from '../math/time-series';
import { annualTotalReturns, returnStats, ReturnStats, yearsIn, YearReturn } from '../political-returns';
import { Party, PRESIDENCIES, presidentAt, REGIME_LABEL, REGIME_TONE, regimeOfYear, termStart, termYear } from '../politics';
import { recessionPeriods } from './macro-helpers';
import { eventPathsChart } from './event-paths';
import { monthLabel, riskColoredPrice } from './helpers';
import { COLORS, def, GROUPS, partyByDay, partyTone, RETURNS_NOTE } from './politics-helpers';
import type { MetricDef } from './types';

function groupBars(years: YearReturn[], label: string, pick: (s: ReturnStats) => number, format: BarChart['format']): BarChart {
  return {
    kind: 'bars',
    categories: GROUPS.map((g) => REGIME_LABEL[g]),
    series: [{ label, values: GROUPS.map((g) => pick(returnStats(yearsIn(years, g)))) }],
    format,
    colorBy: GROUPS.map((g) => REGIME_TONE[g]),
  };
}

function statsTable(years: YearReturn[]): TableChart {
  return {
    kind: 'table',
    columns: [
      { label: 'Anos', format: 'num' }, { label: 'Média', format: 'pct' }, { label: 'Mediana', format: 'pct' }, { label: 'Desvio-padrão', format: 'pct' },
      { label: 'Anos positivos', format: 'pct' }, { label: 'Pior ano', format: 'pct' }, { label: 'Melhor ano', format: 'pct' },
    ],
    rows: GROUPS.map((g) => {
      const s = returnStats(yearsIn(years, g));
      return { label: REGIME_LABEL[g], values: [s.n, s.mean, s.median, s.std, s.positive, s.worst, s.best] };
    }),
  };
}

const regimes: MetricDef[] = [
  def('price-by-political-regime', 'S&P 500 por partido do presidente', 'Regimes políticos', `O S&P 500 desde 1871 (média mensal, Shiller), pintado pelo partido do presidente. ${COLORS}`, async (ctx) => {
    const price = await ctx.series('shiller.price');
    return { chart: { kind: 'time', xType: 'date', panes: [{ height: 1, yScale: 'log', format: 'num', series: [riskColoredPrice('S&P 500', price, partyByDay(price), ['Democrata', 'Republicano'])] }] } };
  }),
  def('drawdown-by-political-regime', 'Quedas do S&P 500 por partido do presidente', 'Regimes políticos', `Distância do S&P 500 ao máximo anterior, pintada pelo partido do presidente. ${COLORS}`, async (ctx) => {
    const price = await ctx.series('shiller.price');
    const dd = zip(price, cummax(price), (p, m) => (p / m - 1) * 100);
    return { chart: { kind: 'time', xType: 'date', panes: [{ height: 1, yScale: 'linear', format: 'pct', series: [riskColoredPrice('Queda desde o máximo', dd, partyByDay(dd), ['Democrata', 'Republicano'])], hlines: [{ y: 0 }] }] } };
  }),
  def('annual-return-by-political-regime', 'Retorno anual por regime político', 'Regimes políticos', `Retorno anual médio por partido do presidente e por governo unificado ou dividido. ${RETURNS_NOTE}`, async (ctx) => ({
    chart: groupBars(await annualTotalReturns(ctx), 'Retorno médio', (s) => s.mean, 'pct'),
  })),
  def('annual-return-distribution-by-political-regime', 'Distribuição dos retornos anuais por regime', 'Regimes políticos', `Quantos anos, média, mediana, dispersão e extremos dos retornos anuais em cada regime. ${RETURNS_NOTE}`, async (ctx) => ({
    chart: statsTable(await annualTotalReturns(ctx)),
  })),
  def('annual-sharpe-by-political-regime', 'Sharpe anual por regime político', 'Regimes políticos', `Retorno anual acima da taxa do Tesouro a 10 anos, a dividir pelo seu desvio-padrão. ${RETURNS_NOTE}`, async (ctx) => ({
    chart: groupBars(await annualTotalReturns(ctx), 'Sharpe', (s) => s.sharpe, 'num'),
  })),
  def('annual-return-timeline-by-political-regime', 'Retorno de cada ano por partido do presidente', 'Regimes políticos', `O retorno total de cada ano. ${COLORS} ${RETURNS_NOTE}`, async (ctx) => {
    const years = await annualTotalReturns(ctx);
    return {
      chart: {
        kind: 'bars',
        categories: years.map((y) => String(y.year)),
        series: [{ label: 'Retorno anual', values: years.map((y) => y.ret) }],
        format: 'pct',
        colorBy: years.map((y) => partyTone(regimeOfYear(y.year)?.president ?? 'R')),
      },
    };
  }),
];

const cycles: MetricDef[] = [
  def('annual-return-by-presidential-cycle', 'Retorno por ano do mandato presidencial', 'Ciclos presidenciais', `Retorno médio no 1.º ano (tomada de posse) ao 4.º (eleições) do mandato, por partido do presidente. ${RETURNS_NOTE}`, async (ctx) => {
    const years = await annualTotalReturns(ctx);
    const byTerm = (filter: (y: YearReturn) => boolean) => [1, 2, 3, 4].map((t) => mean(years.filter((y) => termYear(y.year) === t && filter(y)).map((y) => y.ret)));
    const party = (p: Party) => (y: YearReturn) => regimeOfYear(y.year)?.president === p;
    return {
      chart: {
        kind: 'bars',
        categories: ['1.º ano', '2.º ano', '3.º ano', '4.º ano (eleições)'],
        series: [
          { label: 'Todos', values: byTerm(() => true), color: 'muted' },
          { label: 'Presidente democrata', values: byTerm(party('D')), color: 's1' },
          { label: 'Presidente republicano', values: byTerm(party('R')), color: 's8' },
        ],
        format: 'pct',
      },
    };
  }),
  def('presidential-term-return-paths', 'S&P 500 em cada mandato presidencial', 'Ciclos presidenciais', 'O S&P 500 desde cada tomada de posse (desde 1929, dados diários), como variação desde esse dia. O mandato atual a cor.', async (ctx) => {
    const spx = await ctx.price('gspc');
    const first = spx.t[0] ?? Infinity;
    const terms = PRESIDENCIES.filter((p) => p.start >= first);
    const events = terms.map((p, i) => ({ day: p.start, days: (terms[i + 1]?.start ?? p.start + 1461) - p.start, highlight: i === terms.length - 1 }));
    return { chart: eventPathsChart(spx, events, 'Dias desde a tomada de posse') };
  }),
];

const congress: MetricDef[] = [
  def('house-senate-return-heatmap', 'Retorno anual por controlo da Câmara e do Senado', 'Congresso', `Retorno anual médio do S&P 500 para cada combinação de maioria na Câmara dos Representantes e no Senado. ${RETURNS_NOTE}`, async (ctx) => {
    const years = await annualTotalReturns(ctx);
    const cell = (house: Party, senate: Party) => mean(years.filter((y) => { const r = regimeOfYear(y.year); return r?.house === house && r.senate === senate; }).map((y) => y.ret));
    return {
      chart: {
        kind: 'heatmap',
        rows: ['Câmara democrata', 'Câmara republicana'],
        cols: ['Senado democrata', 'Senado republicano'],
        values: [[cell('D', 'D'), cell('D', 'R')], [cell('R', 'D'), cell('R', 'R')]],
        format: 'pct',
      },
    };
  }),
];

const recessions: MetricDef[] = [
  def('recession-starts-by-presidential-cycle', 'Início das recessões por ano do mandato', 'Recessões', 'Quantas recessões NBER começaram em cada ano do mandato presidencial (contado desde a tomada de posse), desde 1869.', async (ctx) => {
    // Same recessions and the same term clock as "recession-start-timing-by-presidential-term", so the two agree.
    const periods = (await recessionPeriods(ctx)).filter((p) => p.start >= PRESIDENCIES[0].start);
    const starts = periods.map((p) => Math.min(4, Math.floor((p.start - termStart(p.start)) / 365.25) + 1));
    return {
      chart: {
        kind: 'bars',
        categories: ['1.º ano', '2.º ano', '3.º ano', '4.º ano (eleições)'],
        series: [{ label: 'Recessões', values: [1, 2, 3, 4].map((t) => starts.filter((s) => s === t).length), color: 's1' }],
        format: 'num',
      },
    };
  }),
  def('recession-duration-vs-market-drawdown', 'Duração das recessões e queda do S&P 500', 'Recessões', 'Para cada recessão NBER desde 1871: quantos meses durou e a maior queda do S&P 500 (média mensal, Shiller) entre 6 meses antes do início e o fim.', async (ctx) => {
    const price = await ctx.series('shiller.price');
    const periods = (await recessionPeriods(ctx)).filter((p) => p.start >= price.t[0]);
    return {
      chart: {
        kind: 'table',
        columns: [{ label: 'Meses', format: 'num' }, { label: 'Queda máxima do S&P 500', format: 'pct' }],
        rows: periods.map((p) => ({ label: `${monthLabel(p.start)} · ${presidentAt(p.start)?.name ?? ''}`, values: [Math.round((p.end - p.start) / 30.44), maxDrawdown(price, p.start - 182, p.end)] })),
      },
    };
  }),
  def('recovery-speed-after-recession-troughs', 'S&P 500 depois do fim das recessões', 'Recessões', 'O S&P 500 nos 2 anos seguintes ao fim de cada recessão NBER desde 1929 (dados diários), como variação desde esse dia. A mais recente a cor.', async (ctx) => {
    const spx = await ctx.price('gspc');
    const ends = (await recessionPeriods(ctx)).map((p) => p.end).filter((d) => d >= (spx.t[0] ?? Infinity) && d < (spx.t[spx.t.length - 1] ?? 0));
    return { chart: eventPathsChart(spx, ends.map((day, i) => ({ day, days: 730, highlight: i === ends.length - 1 })), 'Dias desde o fim da recessão') };
  }),
];

export const politicsMetrics: MetricDef[] = [...regimes, ...cycles, ...congress, ...recessions];

