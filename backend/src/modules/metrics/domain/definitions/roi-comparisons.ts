import type { BarChart, HeatmapChart, MetricOutput } from '../chart-spec';
import { assetGroup, assetsFor } from '../asset-scope';
import { coinMarketCaps } from '../crypto-market';
import { isoToDay } from '../../../market-data/domain/days';
import { BOTTOM_WINDOWS, cycleBottoms, cycleTops, windowExtremes } from '../math/cycles';
import { swings } from '../math/events';
import { asOf, last, lagDays, quantile, TS, zip } from '../math/time-series';
import { eventPathsChart } from './event-paths';
import { band, line, monthLabel } from './helpers';
import { alignedPaths, periodReturns } from './roi';
import type { AssetScope, MetricContext, MetricDef } from './types';

const CAT = 'Preço';
const SUB = 'Retorno (ROI)';
const MONTHS = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
const WEEKDAYS = ['Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado', 'Domingo'];

function def(slug: string, title: string, assets: AssetScope, description: string, compute: (ctx: MetricContext) => Promise<MetricOutput>): MetricDef {
  return { slug, title, category: CAT, subcategory: SUB, assets, description, compute };
}

/** Price of `asset` in BTC (days where both trade). */
async function inBtc(ctx: MetricContext, asset: string): Promise<TS> {
  return zip(await ctx.price(asset), await ctx.price('btc'), (a, b) => a / b);
}

const pathsChart = (s: TS, anchors: { t: number; label: string }[], horizon: number, xLabel: string): MetricOutput => ({
  chart: { kind: 'time', xType: 'days', xLabel, panes: [{ height: 1, yScale: 'log', format: 'multiple', series: alignedPaths(s, anchors, horizon), hlines: [{ y: 1 }] }] },
});

// ── Seasonality and bands ──

async function historicalMonthlyAverage(ctx: MetricContext): Promise<MetricOutput> {
  const r = periodReturns(await ctx.price(ctx.asset), (d) => new Date(d * 864e5).toISOString().slice(0, 7));
  const years = [...new Set([...r.keys()].map((k) => Number(k.slice(0, 4))))].sort();
  const sums = MONTHS.map(() => ({ s: 0, n: 0 }));
  const values = years.map((y) => MONTHS.map((_, m) => {
    const v = r.get(`${y}-${String(m + 1).padStart(2, '0')}`);
    if (v !== undefined) {
      sums[m].s += v;
      sums[m].n++;
    }
    return sums[m].n ? sums[m].s / sums[m].n : null;
  }));
  const chart: HeatmapChart = { kind: 'heatmap', rows: years.map(String), cols: MONTHS, values, format: 'pct' };
  return { chart, notes: ['Cada célula é a média do retorno desse mês em todos os anos até ao ano da linha: mostra como a "sazonalidade" foi mudando.'] };
}

async function roiBands(ctx: MetricContext): Promise<MetricOutput> {
  const p = await ctx.price(ctx.asset);
  const roi = zip(p, lagDays(p, 365), (a, b) => a / b - 1).v.filter((x, i) => Number.isFinite(x) && p.t[i] - p.t[0] >= 365);
  if (roi.length < 365) return { chart: { kind: 'time', xType: 'date', panes: [] }, notes: ['Histórico insuficiente.'] };
  const lag = lagDays(p, 365);
  const at = (q: number): TS => {
    const growth = 1 + quantile(roi, q);
    return { t: p.t, v: lag.v.map((b, i) => (p.t[i] - p.t[0] >= 365 ? b * growth : NaN)) };
  };
  const series = [band('5–95%', at(0.05), at(0.95), 'muted'), band('25–75%', at(0.25), at(0.75), 's1'), line('Mediana', at(0.5), { color: 's1', dash: true }), line('Preço', p, { color: 'ink' })];
  const now = zip(p, lag, (a, b) => a / b - 1);
  const pct = ((roi.filter((x) => x <= (last(now)?.v ?? NaN)).length / roi.length) * 100);
  return { chart: { kind: 'time', xType: 'date', panes: [{ height: 1, yScale: 'log', format: 'usd', series }] }, stats: [{ label: 'Percentil do ROI a 1 ano hoje', value: pct, format: 'pct' }] };
}

// ── Cycles, compared across coins ──

async function bottomComparison(ctx: MetricContext): Promise<MetricOutput> {
  const p = await ctx.price(ctx.asset);
  const anchors = windowExtremes(p, BOTTOM_WINDOWS, 'min').map((a) => ({ t: a.t, label: `Fundo ${monthLabel(a.t)}` }));
  return pathsChart(p, anchors, 1500, 'Dias desde o fundo');
}

async function bottomComparisonInBtc(ctx: MetricContext): Promise<MetricOutput> {
  const pair = await inBtc(ctx, ctx.asset);
  // Only the bottoms after the coin's first price: earlier ones would be a flat line at 1.
  const anchors = cycleBottoms(await ctx.price('btc'))
    .filter((a) => pair.t.length > 0 && a.t >= pair.t[0])
    .map((a) => ({ t: a.t, label: `Fundo do BTC ${monthLabel(a.t)}` }));
  return pathsChart(pair, anchors, 1500, 'Dias desde o fundo do BTC');
}

/** The largest coins we price today (no stablecoins), by market cap. */
async function largestCoins(ctx: MetricContext, n: number): Promise<string[]> {
  const caps = await coinMarketCaps(ctx);
  const capNow = (a: string) => last(caps.get(a) ?? { t: [], v: [] })?.v ?? 0;
  return assetsFor('crypto').filter((a) => capNow(a) > 0).sort((a, b) => capNow(b) - capNow(a)).slice(0, n);
}

async function inceptionComparison(ctx: MetricContext, pairs: boolean): Promise<MetricOutput> {
  const coins = (await largestCoins(ctx, pairs ? 11 : 10)).filter((c) => !pairs || c !== 'btc');
  const series = await Promise.all(coins.map(async (c, k) => {
    const s = pairs ? await inBtc(ctx, c) : await ctx.price(c);
    return { ...alignedPaths(s, [{ t: s.t[0], label: c.toUpperCase() }], 1460)[0], color: (['s1', 's2', 's3', 's4', 's5', 's6', 's7', 's8', 'muted', 'ink'] as const)[k] };
  }));
  return { chart: { kind: 'time', xType: 'days', xLabel: 'Dias desde o primeiro preço', panes: [{ height: 1, yScale: 'log', format: 'multiple', series, hlines: [{ y: 1 }] }] } };
}

async function sinceLatestPeak(ctx: MetricContext, pairs: boolean): Promise<MetricOutput> {
  const btc = await ctx.price('btc');
  const peak = cycleTops(btc).at(-1);
  if (!peak) return { chart: { kind: 'bars', categories: [], series: [], format: 'pct' } };
  const rows: { coin: string; v: number }[] = [];
  for (const coin of assetsFor('crypto').filter((c) => !pairs || c !== 'btc')) {
    const s = pairs ? await inBtc(ctx, coin) : await ctx.price(coin);
    const end = last(s);
    if (end && s.t[0] <= peak.t && end.t >= peak.t + 30) rows.push({ coin, v: (end.v / asOf(s, peak.t) - 1) * 100 });
  }
  rows.sort((a, b) => b.v - a.v);
  const chart: BarChart = { kind: 'bars', categories: rows.map((r) => r.coin.toUpperCase()), series: [{ label: pairs ? 'Variação em BTC' : 'Variação em USD', values: rows.map((r) => r.v) }], format: 'pct' };
  return { chart, notes: [`Desde o último topo de ciclo do BTC (${monthLabel(peak.t)}).`] };
}

async function subCycleBottoms(ctx: MetricContext): Promise<MetricOutput> {
  const p = await ctx.price(ctx.asset);
  const lows = swings(p, 0.3).filter((s) => s.kind === 'bear' && !s.open).map((s) => s.end);
  const events = lows.map((day, i) => ({ day, days: 365, highlight: i === lows.length - 1 }));
  return { chart: eventPathsChart(p, events, 'Dias desde o mínimo'), stats: [{ label: 'Mínimos (quedas de 30% ou mais)', value: lows.length, format: 'num' }] };
}

/** Fed balance-sheet run-offs (quantitative tightening), from the FOMC announcements. */
const QT_PERIODS: [string, string][] = [['2017-10-01', '2019-07-31'], ['2022-06-01', '2025-11-30']];

async function qtBearMarkets(ctx: MetricContext): Promise<MetricOutput> {
  const [btc, walcl] = await Promise.all([ctx.price('btc'), ctx.series('fred.WALCL')]);
  const regions = QT_PERIODS.map(([a, b]) => ({ x0: isoToDay(a), x1: isoToDay(b), label: 'QT (Fed a reduzir o balanço)' }));
  const panes = [
    { height: 3, yScale: 'log' as const, format: 'usd' as const, series: [line('BTC', btc, { color: 'ink' })] },
    { height: 2, yScale: 'linear' as const, format: 'usd' as const, title: 'Ativos da Fed', series: [line('Balanço da Fed', { t: walcl.t, v: walcl.v.map((v) => v * 1e6) }, { color: 's1' })] },
  ];
  const yearAfter = (end: number) => ((last(btc)?.t ?? 0) >= end + 365 ? (asOf(btc, end + 365) / asOf(btc, end) - 1) * 100 : null);
  const stats = regions.map((r) => ({ label: `BTC no ano após o fim do QT (${monthLabel(r.x1)})`, value: yearAfter(r.x1), format: 'pct' as const }));
  return { chart: { kind: 'time', xType: 'date', panes, regions }, stats };
}

// ── DCA and streaks ──

/** % return of buying 1 USD every `weekday` (0 = Monday) over the last `days` days, valued today. */
function dcaReturn(p: TS, weekday: number, days: number): number | null {
  const end = last(p);
  if (!end || end.t - days < p.t[0]) return null;
  let coins = 0;
  let spent = 0;
  for (let i = 0; i < p.t.length; i++) {
    if (p.t[i] < end.t - days || (p.t[i] + 3) % 7 !== weekday) continue; // day 0 (1970-01-01) was a Thursday
    coins += 1 / p.v[i];
    spent += 1;
  }
  return spent ? ((coins * end.v) / spent - 1) * 100 : null;
}

async function bestDayToDca(ctx: MetricContext): Promise<MetricOutput> {
  const p = await ctx.price(ctx.asset);
  const windows: [string, number, 's1' | 's2' | 's3'][] = [['1 ano', 365, 's1'], ['2 anos', 730, 's2'], ['4 anos', 1461, 's3']];
  const series = windows.map(([label, days, color]) => ({ label, values: WEEKDAYS.map((_, w) => dcaReturn(p, w, days)), color }));
  const notes = assetGroup(ctx.asset) === 'tradfi' ? ['Ao fim de semana não há negociação: comprar ao sábado ou domingo é comprar ao fecho de sexta.'] : [];
  return { chart: { kind: 'bars', categories: WEEKDAYS, series, format: 'pct' }, notes };
}

/** Days since the last daily move at least `pct` % in the direction of `sign`. */
function daysSinceMove(p: TS, pct: number, sign: 1 | -1): TS {
  let lastEvent = NaN;
  const v = p.t.map((d, i) => {
    const r = i > 0 ? (p.v[i] / p.v[i - 1] - 1) * 100 : NaN;
    if (sign * r >= pct) lastEvent = d;
    return d - lastEvent;
  });
  return { t: p.t, v };
}

function streakMetric(sign: 1 | -1) {
  return async (ctx: MetricContext): Promise<MetricOutput> => {
    const p = await ctx.price(ctx.asset);
    const thresholds = assetGroup(ctx.asset) === 'tradfi' ? [2, 4, 6] : [5, 10, 15];
    const word = sign === -1 ? 'queda' : 'subida';
    const lines = thresholds.map((t, k) => line(`Dias desde uma ${word} diária de ${t}%`, daysSinceMove(p, t, sign), { color: (['s1', 's2', 's8'] as const)[k] }));
    const panes = [{ height: 2, yScale: 'log' as const, format: 'usd' as const, series: [line('Preço', p, { color: 'ink' })] }, { height: 2, yScale: 'linear' as const, format: 'num' as const, series: lines }];
    return { chart: { kind: 'time', xType: 'date', panes }, stats: lines.map((l) => ({ label: l.label, value: l.y[l.y.length - 1] ?? null, format: 'num' as const })) };
  };
}

export const roiComparisonMetrics: MetricDef[] = [
  def('historical-monthly-average-roi', 'Evolução do retorno médio por mês', 'crypto-tradfi', 'Retorno médio de cada mês do calendário, calculado com os anos até cada ano da tabela.', historicalMonthlyAverage),
  def('roi-bands', 'Bandas de ROI', 'crypto-tradfi', 'Onde estaria o preço hoje se o retorno do último ano fosse igual aos percentis 5, 25, 50, 75 e 95 de todos os retornos a 1 ano do histórico. Os percentis usam todo o histórico (leitura em retrospetiva).', roiBands),
  def('roi-after-bottom-comparison', 'ROI depois dos fundos de ciclo (por moeda)', 'crypto', 'A moeda escolhida a partir do seu mínimo em cada fundo de ciclo do mercado, como múltiplo desse mínimo.', bottomComparison),
  def('roi-after-cycle-bottom-for-crypto-pairs', 'ROI em BTC depois dos fundos de ciclo', 'altcoin', 'A moeda escolhida cotada em BTC, a partir de cada fundo de ciclo do BTC. Acima de 1, a moeda ganhou ao BTC desde o fundo.', bottomComparisonInBtc),
  def('roi-after-inception-comparison', 'ROI desde o início, por moeda', 'none', 'As 10 maiores moedas que acompanhamos, a partir do primeiro preço de cada uma, como múltiplo desse preço (4 primeiros anos).', (ctx) => inceptionComparison(ctx, false)),
  def('roi-after-inception-for-crypto-pairs', 'ROI em BTC desde o início, por moeda', 'none', 'As 10 maiores altcoins que acompanhamos, cotadas em BTC, a partir do primeiro preço de cada uma (4 primeiros anos).', (ctx) => inceptionComparison(ctx, true)),
  def('roi-after-latest-cycle-peak', 'Variação desde o último topo de ciclo', 'none', 'Quanto cada moeda subiu ou caiu, em dólares, desde o dia do último topo de ciclo do BTC.', (ctx) => sinceLatestPeak(ctx, false)),
  def('roi-after-latest-cycle-peak-for-crypto-pairs', 'Variação em BTC desde o último topo de ciclo', 'none', 'Quanto cada moeda ganhou ou perdeu face ao BTC desde o dia do último topo de ciclo do BTC.', (ctx) => sinceLatestPeak(ctx, true)),
  def('roi-after-sub-cycle-bottom', 'ROI depois de mínimos intermédios', 'crypto', 'O preço no ano seguinte a cada mínimo depois de uma queda de 30% ou mais (dentro e fora dos fundos de ciclo), como variação desde o mínimo. O mais recente a cor.', subCycleBottoms),
  def('qt-ending-bear-markets', 'O fim do QT e os mercados em baixa', 'btc', 'O BTC com os períodos em que a Fed reduziu o balanço (QT) sombreados. Os dois fins de QT anteriores coincidiram com o início de subidas fortes.', qtBearMarkets),
  def('best-day-to-dca', 'Melhor dia da semana para comprar (DCA)', 'crypto-tradfi', 'Retorno de comprar o mesmo valor todas as semanas, sempre no mesmo dia, durante o último ano, 2 anos e 4 anos.', bestDayToDca),
  def('days-since-percentage-decline', 'Dias desde uma queda diária forte', 'crypto-tradfi', 'Quantos dias passaram desde a última queda diária de pelo menos X% (5, 10 e 15% em crypto; 2, 4 e 6% em ações e matérias-primas).', streakMetric(-1)),
  def('days-since-percentage-gain', 'Dias desde uma subida diária forte', 'crypto-tradfi', 'Quantos dias passaram desde a última subida diária de pelo menos X% (5, 10 e 15% em crypto; 2, 4 e 6% em ações e matérias-primas).', streakMetric(1)),
];
