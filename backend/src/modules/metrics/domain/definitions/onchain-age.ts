/**
 * BTC metrics that need the age of every coin (UTXO), from BGeometrics: SOPR, RHODL,
 * supply in profit, coin days destroyed and what derives from it. The free source only
 * serves the last ~4 years, so every chart starts where its data starts.
 */
import type { MetricOutput, Pane } from '../chart-spec';
import { ema, from, last, map, sma, TS, zip } from '../math/time-series';
import { area, bars, line } from './helpers';
import type { MetricContext, MetricDef } from './types';

const CAT = 'On-chain';
const SOURCE = 'Fonte: BGeometrics. O plano gratuito só tem os últimos 4 anos; o histórico guardado cresce a cada dia.';

type Format = 'usd' | 'num' | 'multiple' | 'pct' | 'compact';

function def(slug: string, title: string, subcategory: string, description: string, compute: (ctx: MetricContext) => Promise<MetricOutput>): MetricDef {
  return { slug, title, category: CAT, subcategory, assets: 'btc', description: `${description} ${SOURCE}`, compute };
}

/** BTC price over the same days as the metric, on a log pane on top. */
async function pricePane(ctx: MetricContext, metric: TS, extra: Pane['series'] = []): Promise<Pane> {
  const p = from(await ctx.price('btc'), metric.t[0] ?? Infinity);
  return { height: 3, yScale: 'log', format: 'usd', series: [line('Preço', p, { color: 'ink' }), ...extra] };
}

const stat = (label: string, s: TS, format: Format = 'num') => ({ label, value: last(s)?.v ?? null, format });

async function withPrice(ctx: MetricContext, metric: TS, pane: Pane, stats: MetricOutput['stats']): Promise<MetricOutput> {
  return { chart: { kind: 'time', xType: 'date', panes: [await pricePane(ctx, metric), pane] }, stats };
}

/** Coins moved on-chain per day, in BTC (USD volume over price). */
async function transferredBtc(ctx: MetricContext): Promise<TS> {
  return zip(await ctx.series('bc.btc.txVolumeUsd'), await ctx.series('cm.btc.PriceUSD'), (usd, p) => (p > 0 ? usd / p : NaN));
}

async function soprOutput(ctx: MetricContext): Promise<MetricOutput> {
  const s = ema(await ctx.series('bg.btc.sopr'), 7);
  return withPrice(ctx, s, { height: 2, yScale: 'linear', format: 'num', series: [line('SOPR (média 7 dias)', s, { color: 's1' })], hlines: [{ y: 1 }] }, [stat('SOPR', s)]);
}

async function rhodlOutput(ctx: MetricContext): Promise<MetricOutput> {
  const r = await ctx.series('bg.btc.rhodl');
  return withPrice(ctx, r, { height: 2, yScale: 'log', format: 'num', series: [line('RHODL', r, { color: 's1' })] }, [stat('RHODL', r)]);
}

async function supplyProfitOutput(ctx: MetricContext): Promise<MetricOutput> {
  const profit = zip(await ctx.series('bg.btc.supplyProfit'), await ctx.series('cm.btc.SplyCur'), (a, b) => (b > 0 ? 100 * Math.min(1, a / b) : NaN));
  const loss = map(profit, (x) => 100 - x);
  const pane: Pane = { height: 2, yScale: 'linear', format: 'pct', yDomain: [0, 100], hlines: [{ y: 50 }], series: [area('Em lucro', profit, 's1'), line('Em prejuízo', loss, { color: 's2' })] };
  return withPrice(ctx, profit, pane, [stat('Em lucro', profit, 'pct'), stat('Em prejuízo', loss, 'pct')]);
}

async function cddOutput(ctx: MetricContext, days: number): Promise<MetricOutput> {
  const raw = await ctx.series('bg.btc.cdd');
  const avg = sma(raw, days);
  const series = days === 7 ? [bars('CDD diário', raw), line('Média de 7 dias', avg, { color: 's2' })] : [line(`Média de ${days} dias`, avg, { color: 's1' })];
  return withPrice(ctx, raw, { height: 2, yScale: 'log', format: 'compact', series }, [stat(days === 7 ? 'Média de 7 dias' : `Média de ${days} dias`, avg, 'compact')]);
}

/** Value days destroyed (CDD × price): its 30-day mean over its 365-day mean. */
async function vddOutput(ctx: MetricContext): Promise<MetricOutput> {
  const vdd = zip(await ctx.series('bg.btc.cdd'), await ctx.series('cm.btc.PriceUSD'), (c, p) => c * p);
  const m = zip(sma(vdd, 30), sma(vdd, 365), (a, b) => (b > 0 ? a / b : NaN));
  return withPrice(ctx, m, { height: 2, yScale: 'log', format: 'multiple', series: [line('Múltiplo VDD', m, { color: 's1' })], hlines: [{ y: 1 }, { y: 2.9 }] }, [stat('Múltiplo VDD', m, 'multiple')]);
}

/** Average age, in days, of the coins that moved: CDD over coins transferred (30-day means). */
async function dormancyOutput(ctx: MetricContext): Promise<MetricOutput> {
  const d = zip(sma(await ctx.series('bg.btc.cdd'), 30), sma(await transferredBtc(ctx), 30), (c, v) => (v > 0 ? c / v : NaN));
  return withPrice(ctx, d, { height: 2, yScale: 'log', format: 'num', series: [line('Dormancy (dias)', d, { color: 's1' })] }, [stat('Dormancy (dias)', d)]);
}

async function terminalPriceOutput(ctx: MetricContext): Promise<MetricOutput> {
  const tp = await ctx.series('bg.btc.terminalPrice');
  const top = await pricePane(ctx, tp, [line('Preço terminal', tp, { color: 's1' })]);
  const ratio = zip(await ctx.series('cm.btc.PriceUSD'), tp, (p, t) => (t > 0 ? p / t : NaN));
  return { chart: { kind: 'time', xType: 'date', panes: [top] }, stats: [stat('Preço terminal', tp, 'usd'), stat('Preço / terminal', ratio, 'multiple')] };
}

async function livelinessOutput(ctx: MetricContext): Promise<MetricOutput> {
  const l = await ctx.series('bg.btc.liveliness');
  return withPrice(ctx, l, { height: 2, yScale: 'linear', format: 'num', series: [line('Liveliness', l, { color: 's1' })] }, [stat('Liveliness', l)]);
}

export const onchainAgeMetrics: MetricDef[] = [
  def('sopr', 'SOPR (lucro das moedas gastas)', 'Lucro e prejuízo', 'Preço de venda a dividir pelo preço de compra das moedas que se moveram nesse dia (média exponencial de 7 dias). Acima de 1, quem vende fá-lo em lucro; em mercados de alta o 1 costuma servir de suporte.', soprOutput),
  def('rhodl-ratio', 'RHODL Ratio', 'Oferta', 'Valor realizado das moedas com 1 semana a dividir pelo das moedas com 1 a 2 anos. Alto quando o dinheiro novo domina, o que aconteceu perto de topos de ciclo.', rhodlOutput),
  def('supply-in-profit', 'Oferta em lucro e em prejuízo', 'Lucro e prejuízo', 'Fração das moedas cujo preço da última movimentação está abaixo do preço de hoje (em lucro) ou acima (em prejuízo).', supplyProfitOutput),
  def('coin-days-destroyed', 'Coin Days Destroyed', 'Idade das moedas', 'Cada moeda acumula um dia por cada dia parada; quando se move, esses dias são destruídos. Picos mostram moedas antigas a mexer-se, muitas vezes detentores de longo prazo a vender.', (ctx) => cddOutput(ctx, 7)),
  def('coin-days-destroyed90d', 'Coin Days Destroyed (90 dias)', 'Idade das moedas', 'Média de 90 dias dos coin days destroyed: a tendência de fundo da atividade das moedas antigas.', (ctx) => cddOutput(ctx, 90)),
  def('value-days-destroyed', 'Value Days Destroyed Multiple', 'Idade das moedas', 'Coin days destroyed vezes o preço (VDD), média de 30 dias a dividir pela de 365. Acima de 2,9 coincidiu com topos: moedas antigas a vender caro.', vddOutput),
  def('dormancy', 'Dormancy', 'Idade das moedas', 'Idade média, em dias, das moedas transferidas: coin days destroyed a dividir pelas moedas que se moveram (médias de 30 dias; volume da blockchain.com).', dormancyOutput),
  def('terminal-price', 'Preço terminal', 'Avaliação', 'Preço transferido (coin days destroyed acumulados face à oferta) vezes 21. Historicamente ficou perto dos topos de ciclo.', terminalPriceOutput),
  def('liveliness', 'Liveliness', 'Idade das moedas', 'Coin days destroyed acumulados a dividir pelos coin days criados acumulados. Sobe quando os detentores de longo prazo vendem e desce quando acumulam.', livelinessOutput),
];
