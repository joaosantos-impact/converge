import type { MetricOutput } from '../chart-spec';
import { dailyBreadth, DailyBreadth } from '../crypto-market';
import { cumsum, ema, last, sma, TS } from '../math/time-series';
import { line } from './helpers';
import type { MetricContext, MetricDef } from './types';

const SUB = 'Avanços e recuos';
const UNIVERSE = 'Conta as moedas que acompanhamos (preços diários da Coin Metrics, sem stablecoins), só nos dias com pelo menos 10 moedas.';

const series = (b: DailyBreadth, f: (up: number, down: number) => number): TS => ({ t: b.t, v: b.t.map((_, i) => f(b.advances[i], b.declines[i])) });

async function withBtc(ctx: MetricContext, title: string, s: TS, format: 'num' | 'ratio', hline?: number): Promise<MetricOutput> {
  const btc = await ctx.price('btc');
  const start = s.t[0] ?? 0;
  const panes = [
    { height: 2, yScale: 'log' as const, format: 'usd' as const, series: [line('BTC', { t: btc.t.filter((d) => d >= start), v: btc.v.filter((_, i) => btc.t[i] >= start) }, { color: 'ink' })] },
    { height: 2, yScale: 'linear' as const, format, title, series: [line(title, s, { color: 's1' })], hlines: hline === undefined ? undefined : [{ y: hline }] },
  ];
  return { chart: { kind: 'time', xType: 'date', panes }, stats: [{ label: `${title} (hoje)`, value: last(s)?.v ?? null, format }] };
}

async function advanceDeclineRatio(ctx: MetricContext): Promise<MetricOutput> {
  const b = await dailyBreadth(ctx);
  const ratio = sma(series(b, (up, down) => up / Math.max(1, down)), 7);
  return withBtc(ctx, 'Avanços / recuos (média 7 dias)', ratio, 'ratio', 1);
}

async function advanceDeclineIndex(ctx: MetricContext): Promise<MetricOutput> {
  const b = await dailyBreadth(ctx);
  return withBtc(ctx, 'Linha avanço-recuo', cumsum(series(b, (up, down) => up - down)), 'num');
}

async function absoluteBreadth(ctx: MetricContext): Promise<MetricOutput> {
  const b = await dailyBreadth(ctx);
  const abi = ema(series(b, (up, down) => (Math.abs(up - down) / (up + down)) * 100), 10);
  return withBtc(ctx, 'Índice de amplitude absoluta (EMA 10)', abi, 'num');
}

function def(slug: string, title: string, description: string, compute: (ctx: MetricContext) => Promise<MetricOutput>): MetricDef {
  return { slug, title, category: 'Preço', subcategory: SUB, description: `${description} ${UNIVERSE}`, assets: 'none', compute };
}

export const breadthMetrics: MetricDef[] = [
  def('advance-decline-ratios', 'Rácio avanços/recuos', 'Número de moedas que fecharam o dia a subir a dividir pelo número das que fecharam a descer (média de 7 dias). Acima de 1, a maioria do mercado está a subir.', advanceDeclineRatio),
  def('advance-decline-index', 'Linha avanço-recuo', 'Soma acumulada, dia a dia, das moedas a subir menos as moedas a descer. Quando o BTC faz máximos e esta linha não, a subida está a ser feita por poucas moedas.', advanceDeclineIndex),
  def('absolute-breadth-index', 'Índice de amplitude absoluta', 'Diferença absoluta entre moedas a subir e a descer, em % das que mexeram (média exponencial de 10 dias). Valores altos indicam dias em que quase tudo se move na mesma direção, típico de fases de pânico ou euforia.', absoluteBreadth),
];
