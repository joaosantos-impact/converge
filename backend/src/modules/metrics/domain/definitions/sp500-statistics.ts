import { lowAfter, returnOver, swings, zeroCrossings } from '../math/events';
import { logLinearRisk } from '../math/risk';
import { last, quantile, TS } from '../math/time-series';
import { excessCapeYield, ratio, real, series, shillerMonthly, totalReturn, totalReturnCape } from '../sp500';
import { eventPathsChart } from './event-paths';
import { line, monthLabel } from './helpers';
import { emptyBars, emptyTime, riskHistoryOutput, timeInRiskBands } from './risk-charts';
import type { MetricContext, MetricDef } from './types';
import type { MetricOutput, Pane, ValueFormat } from '../chart-spec';

const CAT = 'Estatísticas do S&P 500';
const SHILLER = 'Dados mensais de Robert Shiller desde 1871.';

function def(slug: string, title: string, subcategory: string, description: string, compute: (ctx: MetricContext) => Promise<MetricOutput>): MetricDef {
  return { slug, title, category: CAT, subcategory, description, assets: 'none', compute };
}

/** One pane with a line and its historical median as a reference. */
function withMedian(label: string, s: TS, format: ValueFormat, log = false): MetricOutput {
  const median = quantile(s.v, 0.5);
  const pane: Pane = { height: 1, yScale: log ? 'log' : 'linear', format, series: [line(label, s, { color: 's1' })], hlines: [{ y: median, label: 'Mediana' }] };
  return {
    chart: { kind: 'time', xType: 'date', panes: [pane] },
    stats: [{ label: 'Hoje', value: last(s)?.v ?? null, format }, { label: 'Mediana histórica', value: median, format }],
  };
}

function singleLine(label: string, s: TS, format: ValueFormat, log = true): MetricOutput {
  return {
    chart: { kind: 'time', xType: 'date', panes: [{ height: 1, yScale: log ? 'log' : 'linear', format, series: [line(label, s, { color: 's1' })] }] },
    stats: [{ label: 'Último', value: last(s)?.v ?? null, format }],
  };
}

const yieldsAndRatios: MetricDef[] = [
  def('sp500-dividend-yield', 'Dividend yield do S&P 500', 'Yields', `Dividendos dos últimos 12 meses a dividir pelo preço. ${SHILLER}`, async (ctx) => {
    const m = await shillerMonthly(ctx);
    return withMedian('Dividend yield', ratio(m, m.dividend, m.price, 100), 'pct');
  }),
  def('sp500-earnings-yield', 'Earnings yield do S&P 500', 'Yields', `Lucros dos últimos 12 meses a dividir pelo preço (o inverso do P/E), comparado com a taxa do Tesouro a 10 anos. ${SHILLER}`, async (ctx) => {
    const m = await shillerMonthly(ctx);
    const ey = ratio(m, m.earnings, m.price, 100);
    return {
      chart: { kind: 'time', xType: 'date', panes: [{ height: 1, yScale: 'linear', format: 'pct', series: [line('Earnings yield', ey, { color: 's1' }), line('Tesouro 10 anos', series(m, m.gs10), { color: 's2' })] }] },
      stats: [{ label: 'Earnings yield', value: last(ey)?.v ?? null, format: 'pct' }, { label: 'Tesouro 10 anos', value: last(series(m, m.gs10))?.v ?? null, format: 'pct' }],
    };
  }),
  def('sp500-excess-cape-yield', 'Excess CAPE yield', 'Yields', `O yield do CAPE (1 / CAPE) menos a taxa real a 10 anos (taxa nominal menos a inflação média dos 10 anos anteriores). Quanto mais alto, mais atrativas as ações face às obrigações. ${SHILLER}`, async (ctx) => {
    const m = await shillerMonthly(ctx);
    return withMedian('Excess CAPE yield', excessCapeYield(m, await ctx.series('shiller.cape')), 'pct');
  }),
  def('sp500-trailing-pe-ratio', 'P/E do S&P 500', 'Rácios', `Preço a dividir pelos lucros dos últimos 12 meses. Dispara em recessões, quando os lucros caem mais do que o preço. ${SHILLER}`, async (ctx) => {
    const m = await shillerMonthly(ctx);
    return withMedian('P/E', ratio(m, m.price, m.earnings), 'multiple', true);
  }),
  def('sp500-shiller-pe-ratio', 'CAPE (P/E de Shiller)', 'Rácios', `Preço real a dividir pela média de 10 anos dos lucros reais, o que suaviza o ciclo económico. ${SHILLER}`, async (ctx) => {
    return withMedian('CAPE', await ctx.series('shiller.cape'), 'multiple');
  }),
  def('sp500-total-return-cape-ratio', 'CAPE de retorno total', 'Rácios', `Versão do CAPE com dividendos reinvestidos, que corrige o efeito das empresas distribuírem hoje menos lucros em dividendos do que no passado. ${SHILLER}`, async (ctx) => {
    return withMedian('CAPE de retorno total', totalReturnCape(await shillerMonthly(ctx)), 'multiple');
  }),
];

const realValues: MetricDef[] = [
  def('sp500-real-price', 'Preço real do S&P 500', 'Valores reais', `O índice em dólares de hoje (deflacionado pelo CPI). ${SHILLER}`, async (ctx) => {
    const m = await shillerMonthly(ctx);
    return singleLine('Preço real', real(m, m.price), 'usd');
  }),
  def('sp500-real-dividends', 'Dividendos reais do S&P 500', 'Valores reais', `Dividendos de 12 meses em dólares de hoje. ${SHILLER}`, async (ctx) => {
    const m = await shillerMonthly(ctx);
    return singleLine('Dividendos reais', real(m, m.dividend), 'usd');
  }),
  def('sp500-real-earnings', 'Lucros reais do S&P 500', 'Valores reais', `Lucros de 12 meses em dólares de hoje. ${SHILLER}`, async (ctx) => {
    const m = await shillerMonthly(ctx);
    return singleLine('Lucros reais', real(m, m.earnings), 'usd', false);
  }),
  def('sp500-real-total-return-price', 'Retorno total real do S&P 500', 'Valores reais', `O índice com dividendos reinvestidos, em dólares de hoje, comparado com o preço real sem dividendos. ${SHILLER}`, async (ctx) => {
    const m = await shillerMonthly(ctx);
    const tr = real(m, totalReturn(m).v);
    return {
      chart: { kind: 'time', xType: 'date', panes: [{ height: 1, yScale: 'log', format: 'usd', series: [line('Retorno total real', tr, { color: 's1' }), line('Preço real', real(m, m.price), { color: 's2' })] }] },
      stats: [{ label: 'Retorno total real', value: last(tr)?.v ?? null, format: 'usd' }],
    };
  }),
];

const RISK_METHOD = 'Bandas nos percentis 3 e 97 dos desvios a uma regressão log-linear do preço mensal desde 1871 (Shiller). Como usam todo o histórico, o risco passado é uma leitura em retrospetiva.';

const risk: MetricDef[] = [
  def('sp500-risk', 'Risco do S&P 500', 'Risco', `Risco de 0 a 1 do S&P 500. ${RISK_METHOD}`, async (ctx) => {
    const price = await ctx.series('shiller.price');
    const r = logLinearRisk(price);
    return r ? riskHistoryOutput(price, r) : emptyTime();
  }),
  def('sp500-time-spent-in-risk-bands', 'Tempo do S&P 500 em cada banda de risco', 'Risco', `Percentagem dos meses desde 1871 passada em cada banda de risco de 0,1. ${RISK_METHOD}`, async (ctx) => {
    const r = logLinearRisk(await ctx.series('shiller.price'));
    return r ? { chart: timeInRiskBands(r.risk, 'Meses') } : emptyBars();
  }),
];

const marketPhases: MetricDef[] = [
  def('roi-during-sp-bear-market', 'ROI durante os mercados em baixa do S&P 500', 'Retorno', 'Cada mercado em baixa desde 1928 (queda de 20% ou mais desde um máximo), como variação desde o máximo. O mais recente a cor.', (ctx) => phasePaths(ctx, 'bear')),
  def('roi-during-sp-bull-market', 'ROI durante os mercados em alta do S&P 500', 'Retorno', 'Cada mercado em alta desde 1928 (subida de 20% ou mais desde um mínimo), como variação desde o mínimo. O mais recente a cor.', (ctx) => phasePaths(ctx, 'bull')),
];

async function phasePaths(ctx: MetricContext, kind: 'bull' | 'bear'): Promise<MetricOutput> {
  const spx = await ctx.price('gspc');
  const phases = swings(spx).filter((s) => s.kind === kind);
  const events = phases.map((p, i) => ({ day: p.start, days: p.end - p.start, highlight: i === phases.length - 1 }));
  const closed = phases.filter((p) => !p.open);
  return {
    chart: eventPathsChart(spx, events, kind === 'bear' ? 'Dias desde o máximo' : 'Dias desde o mínimo'),
    stats: [
      { label: kind === 'bear' ? 'Mercados em baixa' : 'Mercados em alta', value: phases.length, format: 'num' },
      { label: 'Variação mediana', value: quantile(closed.map((p) => p.change), 0.5), format: 'pct' },
      { label: 'Duração mediana (dias)', value: quantile(closed.map((p) => p.end - p.start), 0.5), format: 'num' },
    ],
  };
}

const INVERSION_DAYS = 3 * 365;
const INVERSION_NOTE = 'Inversões: o spread 10 anos − 3 meses (FRED T10Y3M, desde 1982) passa abaixo de zero depois de pelo menos 3 meses acima, com 2 anos de intervalo mínimo entre inversões.';

/** Days the 10y−3m spread turned negative (one per inversion episode). */
async function inversions(ctx: MetricContext): Promise<number[]> {
  return zeroCrossings(await ctx.series('fred.T10Y3M'), -1, 90, 730);
}

const yieldCurve: MetricDef[] = [
  def('roi-after-yield-curve-inversion', 'S&P 500 depois da inversão da curva', 'Retorno', `O S&P 500 nos 3 anos seguintes a cada inversão da curva de rendimentos. ${INVERSION_NOTE}`, async (ctx) => {
    const spx = await ctx.price('gspc');
    const days = await inversions(ctx);
    const events = days.map((day, i) => ({ day, days: INVERSION_DAYS, highlight: i === days.length - 1 }));
    return {
      chart: eventPathsChart(spx, events, 'Dias desde a inversão'),
      stats: [
        { label: 'Inversões', value: days.length, format: 'num' },
        { label: 'Retorno mediano a 1 ano', value: quantile(days.map((d) => returnOver(spx, d, 365)), 0.5), format: 'pct' },
        { label: 'Retorno mediano a 2 anos', value: quantile(days.map((d) => returnOver(spx, d, 730)), 0.5), format: 'pct' },
      ],
    };
  }),
  def('roi-to-low-after-yield-curve-inversion', 'Do início da inversão ao mínimo do S&P 500', 'Retorno', `Para cada inversão da curva: a maior queda do S&P 500 nos 3 anos seguintes, quantos dias demorou a chegar lá e o retorno a 1 e 2 anos. ${INVERSION_NOTE}`, async (ctx) => {
    const spx = await ctx.price('gspc');
    const rows = (await inversions(ctx)).map((d) => inversionRow(spx, d));
    return {
      chart: {
        kind: 'table',
        columns: [
          { label: 'Queda até ao mínimo', format: 'pct' },
          { label: 'Dias até ao mínimo', format: 'num' },
          { label: 'Retorno a 1 ano', format: 'pct' },
          { label: 'Retorno a 2 anos', format: 'pct' },
        ],
        rows,
      },
    };
  }),
];

function inversionRow(spx: TS, day: number): { label: string; values: (number | null)[] } {
  const low = lowAfter(spx, day, INVERSION_DAYS);
  const finite = (v: number) => (Number.isFinite(v) ? v : null);
  return {
    label: monthLabel(day),
    values: [low ? Math.min(0, low.pct) : null, low && low.pct < 0 ? low.day - day : null, finite(returnOver(spx, day, 365)), finite(returnOver(spx, day, 730))],
  };
}

export const sp500StatisticsMetrics: MetricDef[] = [...yieldsAndRatios, ...realValues, ...risk, ...marketPhases, ...yieldCurve];

