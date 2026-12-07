/**
 * Ethereum burn and fees from Coin Metrics community data. Since EIP-1559 (London,
 * 5 Aug 2021) the base fee is burnt, so the ETH burnt each day is the issuance minus
 * the change in supply. Summed, it matches the ~4.6 M ETH ultrasound.money reports.
 */
import type { MetricOutput, Pane } from '../chart-spec';
import { cumsum, from, lagDays, last, rollingSum, sma, TS, zip } from '../math/time-series';
import { area, bars, line } from './helpers';
import type { MetricContext, MetricDef } from './types';

/** 2021-08-05, the London upgrade (EIP-1559), in days since 1970-01-01. */
export const LONDON_DAY = 18844;

const stat = (label: string, s: TS, format: 'usd' | 'compact' | 'pct') => ({ label, value: last(s)?.v ?? null, format });

/** ETH burnt per day: issuance minus the change in supply, from London on. */
export async function ethBurn(ctx: MetricContext): Promise<TS> {
  const supply = await ctx.series('cm.eth.SplyCur');
  const change = zip(supply, lagDays(supply, 1), (a, b) => a - b);
  return from(zip(await ctx.series('cm.eth.IssTotNtv'), change, (iss, d) => iss - d), LONDON_DAY);
}

async function ethPricePane(ctx: MetricContext, since: number): Promise<Pane> {
  return { height: 2, yScale: 'log', format: 'usd', series: [line('Preço do ETH', from(await ctx.price('eth'), since), { color: 'ink' })] };
}

async function supplyBurntOutput(ctx: MetricContext): Promise<MetricOutput> {
  const burn = await ethBurn(ctx);
  const total = cumsum(burn);
  const panes: Pane[] = [
    await ethPricePane(ctx, LONDON_DAY),
    { height: 2, yScale: 'linear', format: 'compact', title: 'ETH queimado por dia', series: [bars('Por dia', burn), line('Média de 7 dias', sma(burn, 7), { color: 's2' })] },
    { height: 2, yScale: 'linear', format: 'compact', title: 'ETH queimado desde o London', series: [area('Acumulado', total, 's1')] },
  ];
  return { chart: { kind: 'time', xType: 'date', panes }, stats: [stat('Total queimado (ETH)', total, 'compact'), stat('Últimos 30 dias (ETH)', rollingSum(burn, 30), 'compact')] };
}

async function feesOutput(ctx: MetricContext): Promise<MetricOutput> {
  const fees = await ctx.series('cm.eth.FeeTotNtv');
  const perTx = sma(zip(zip(fees, await ctx.series('cm.eth.PriceUSD'), (f, p) => f * p), await ctx.series('cm.eth.TxCnt'), (usd, n) => (n > 0 ? usd / n : NaN)), 7);
  const burnt = zip(rollingSum(await ethBurn(ctx), 30), rollingSum(fees, 30), (b, f) => (f > 0 ? 100 * Math.min(1, Math.max(0, b / f)) : NaN));
  const panes: Pane[] = [
    { height: 2, yScale: 'log', format: 'usd', title: 'Comissão média por transação (média de 7 dias)', series: [line('Por transação', perTx, { color: 's1' })] },
    { height: 2, yScale: 'log', format: 'compact', title: 'Comissões pagas por dia (ETH, média de 7 dias)', series: [line('Comissões', sma(fees, 7), { color: 's2' })] },
    { height: 1, yScale: 'linear', format: 'pct', yDomain: [0, 100], title: 'Parte queimada (30 dias)', series: [area('Queimada', burnt, 's3')] },
  ];
  return { chart: { kind: 'time', xType: 'date', panes }, stats: [stat('Por transação', perTx, 'usd'), stat('Parte queimada', burnt, 'pct')] };
}

export const ethereumFeeMetrics: MetricDef[] = [
  {
    slug: 'supply-burnt',
    title: 'ETH queimado',
    category: 'On-chain',
    subcategory: 'Oferta',
    assets: 'none',
    description: 'Desde o EIP-1559 (agosto de 2021) a taxa base de cada transação é destruída. Calculamos o ETH queimado por dia como a emissão menos a variação da oferta (dados da Coin Metrics).',
    compute: supplyBurntOutput,
  },
  {
    slug: 'gas',
    title: 'Comissões (gas) do Ethereum',
    category: 'On-chain',
    subcategory: 'Atividade',
    assets: 'none',
    description: 'Comissão média por transação em USD, total pago por dia em ETH e a parte que é queimada. O preço do gas em gwei precisa do gas usado por bloco, que as fontes gratuitas sem chave não dão.',
    compute: feesOutput,
  },
];
