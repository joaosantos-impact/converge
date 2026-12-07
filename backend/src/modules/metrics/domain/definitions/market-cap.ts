import type { HeatmapChart, MetricOutput, TableChart } from '../chart-spec';
import { coinMarketCaps, totalCap } from '../crypto-market';
import { CoinData, indexPortfolio } from '../crypto-portfolios';
import { assetsFor } from '../asset-scope';
import { logLogFit } from '../math/regression';
import { asOf, cummax, from, last, map, TS, zip } from '../math/time-series';
import { isoToDay } from '../../../market-data/domain/days';
import { band, line, STABLECOINS } from './helpers';
import type { MetricContext, MetricDef } from './types';

const CAT = 'Preço';
const SUB = 'Capitalização de mercado';
const APPROX = 'Aproximação: soma das capitalizações que a Coin Metrics publica gratuitamente (cerca de 120 moedas, com stablecoins). Quando deixou de publicar a capitalização de uma moeda (BNB, DOT…), seguimos o preço com a oferta desse último dia. Falta a SOL, por isso o total fica abaixo do real.';
const START_2017 = isoToDay('2017-01-01');

function def(slug: string, title: string, description: string, compute: (ctx: MetricContext) => Promise<MetricOutput>): MetricDef {
  return { slug, title, category: CAT, subcategory: SUB, description, assets: 'none', compute };
}

const lastV = (s: TS) => last(s)?.v ?? null;

async function marketCapRegression(ctx: MetricContext): Promise<MetricOutput> {
  const total = from(totalCap(await coinMarketCaps(ctx)), isoToDay('2013-01-01'));
  const fit = logLogFit(total);
  const series = [band('Banda 2,5–97,5%', fit.at(0.025), fit.at(0.975)), line('Valor justo', fit.mid, { color: 's1' }), line('Capitalização total', total, { color: 'ink' })];
  return {
    chart: { kind: 'time', xType: 'date', panes: [{ height: 1, yScale: 'log', format: 'usd', series }] },
    stats: [{ label: 'Total hoje', value: lastV(total), format: 'usd' }, { label: 'Valor justo hoje', value: lastV(fit.mid), format: 'usd' }, { label: 'R²', value: fit.r2, format: 'num' }],
    notes: [APPROX],
  };
}

async function marketCapVsFairValue(ctx: MetricContext): Promise<MetricOutput> {
  const total = from(totalCap(await coinMarketCaps(ctx)), isoToDay('2013-01-01'));
  const ratio = zip(total, logLogFit(total).mid, (a, b) => a / b);
  return {
    chart: { kind: 'time', xType: 'date', panes: [{ height: 1, yScale: 'log', format: 'multiple', series: [line('Total / valor justo', ratio, { color: 's1' })], hlines: [{ y: 1, label: 'Valor justo' }] }] },
    stats: [{ label: 'Hoje', value: lastV(ratio), format: 'multiple' }],
    notes: [APPROX],
  };
}

async function dominance(ctx: MetricContext): Promise<MetricOutput> {
  const caps = await coinMarketCaps(ctx);
  const total = totalCap(caps);
  const share = (s: TS) => zip(s, total, (a, b) => (a / b) * 100);
  const stables = totalCap(new Map([...caps].filter(([c]) => STABLECOINS.has(c))));
  const series = [
    line('BTC', share(caps.get('btc') ?? total), { color: 's2' }),
    line('ETH', share(caps.get('eth') ?? total), { color: 's1' }),
    line('Stablecoins', share(stables), { color: 's3' }),
  ];
  const stats = series.map((s) => ({ label: s.label, value: s.y[s.y.length - 1] ?? null, format: 'pct' as const }));
  return { chart: { kind: 'time', xType: 'date', panes: [{ height: 1, yScale: 'linear', format: 'pct', yDomain: [0, 100], series }] }, stats, notes: [APPROX] };
}

async function altcoinCaps(ctx: MetricContext): Promise<MetricOutput> {
  const caps = await coinMarketCaps(ctx);
  const series = [
    line('Total', from(totalCap(caps), START_2017), { color: 'ink' }),
    line('Sem BTC (TOTAL2)', from(totalCap(caps, ['btc']), START_2017), { color: 's1' }),
    line('Sem BTC nem ETH (TOTAL3)', from(totalCap(caps, ['btc', 'eth']), START_2017), { color: 's2' }),
  ];
  const stats = series.map((s) => ({ label: s.label, value: s.y[s.y.length - 1] ?? null, format: 'usd' as const }));
  return { chart: { kind: 'time', xType: 'date', panes: [{ height: 1, yScale: 'log', format: 'usd', series }] }, stats, notes: [APPROX] };
}

/** Coins with both a price and a market cap, stablecoins left out. */
async function pricedCoins(ctx: MetricContext): Promise<CoinData[]> {
  const caps = await coinMarketCaps(ctx);
  const coins = assetsFor('crypto').filter((a) => caps.has(a));
  return Promise.all(coins.map(async (coin) => ({ coin, price: await ctx.price(coin), cap: caps.get(coin) as TS })));
}

async function capWeightedPortfolios(ctx: MetricContext): Promise<MetricOutput> {
  const coins = await pricedCoins(ctx);
  const btc = from(await ctx.price('btc'), START_2017);
  const grid = btc.t;
  const series = [
    line('Top 10 por capitalização', indexPortfolio(coins, grid, 10, 'cap'), { color: 's1', width: 2 }),
    line('Top 10 com pesos iguais', indexPortfolio(coins, grid, 10, 'equal'), { color: 's2' }),
    line('Só BTC', map(btc, (v) => v / btc.v[0]), { color: 'ink' }),
  ];
  const stats = series.map((s) => ({ label: s.label, value: s.y[s.y.length - 1] ?? null, format: 'multiple' as const }));
  return { chart: { kind: 'time', xType: 'date', panes: [{ height: 1, yScale: 'log', format: 'multiple', series, hlines: [{ y: 1 }] }] }, stats, notes: ['Valor de 1 dólar investido em janeiro de 2017, com as 10 maiores moedas (sem stablecoins) e rebalanceamento no início de cada mês. Sem custos de transação.'] };
}

/** Still trading: priced in the last week, with the price moving (migrated coins such as MATIC keep a frozen price). */
function isLive(c: CoinData): boolean {
  const end = last(c.price);
  if (!end || end.t < (last(c.cap)?.t ?? 0) - 7) return false;
  return c.price.v.slice(-7).some((v) => v !== end.v);
}

const RETURN_WINDOWS: [string, number][] = [['1 dia', 1], ['7 dias', 7], ['30 dias', 30], ['90 dias', 90], ['1 ano', 365]];

function returnsRow(p: TS): (number | null)[] {
  const end = last(p);
  if (!end) return RETURN_WINDOWS.map(() => null).concat(null);
  const ret = (days: number) => (p.t[0] <= end.t - days ? (end.v / asOf(p, end.t - days) - 1) * 100 : null);
  return [...RETURN_WINDOWS.map(([, d]) => ret(d)), (end.v / (last(cummax(p))?.v ?? end.v) - 1) * 100];
}

async function returnsHeatmap(ctx: MetricContext): Promise<MetricOutput> {
  const coins = (await pricedCoins(ctx)).filter(isLive);
  coins.sort((a, b) => (lastV(b.cap) ?? 0) - (lastV(a.cap) ?? 0));
  const top = coins.slice(0, 30);
  const chart: HeatmapChart = { kind: 'heatmap', rows: top.map((c) => c.coin.toUpperCase()), cols: [...RETURN_WINDOWS.map(([l]) => l), 'Desde o máximo'], values: top.map((c) => returnsRow(c.price)), format: 'pct' };
  return { chart, notes: ['As 30 maiores moedas que acompanhamos (sem stablecoins), por capitalização.'] };
}

async function hypotheticals(ctx: MetricContext): Promise<MetricOutput> {
  const coins = (await pricedCoins(ctx)).filter((c) => lastV(c.cap) && lastV(c.price) && isLive(c));
  coins.sort((a, b) => (lastV(b.cap) as number) - (lastV(a.cap) as number));
  const capOf = (coin: string) => lastV(coins.find((c) => c.coin === coin)?.cap ?? { t: [], v: [] }) ?? NaN;
  const targets = [capOf('eth'), capOf('btc'), 1e12];
  const rows = coins.slice(0, 20).map((c) => {
    const price = lastV(c.price) as number;
    const supply = (lastV(c.cap) as number) / price;
    return { label: c.coin.toUpperCase(), values: [price, lastV(c.cap), ...targets.map((t) => t / supply), capOf('btc') / (lastV(c.cap) as number)] };
  });
  const chart: TableChart = {
    kind: 'table',
    columns: [
      { label: 'Preço', format: 'usd' }, { label: 'Capitalização', format: 'usd' }, { label: 'Preço com a cap. do ETH', format: 'usd' },
      { label: 'Preço com a cap. do BTC', format: 'usd' }, { label: 'Preço com 1 bilião de USD', format: 'usd' }, { label: 'Múltiplo até ao BTC', format: 'multiple' },
    ],
    rows,
  };
  return { chart, notes: ['Preço que cada moeda teria com outra capitalização, mantendo a oferta em circulação de hoje.'] };
}

export const marketCapMetrics: MetricDef[] = [
  def('market-cap-logarithmic-regression', 'Regressão logarítmica da capitalização total', 'Regressão do log da capitalização total do mercado crypto contra o log dos dias desde o bloco génese do Bitcoin, com bandas nos percentis 2,5 e 97,5 dos desvios.', marketCapRegression),
  def('market-cap-vs-fair-value', 'Capitalização total vs valor justo', 'A capitalização total a dividir pelo valor justo da regressão logarítmica. Acima de 1, o mercado está acima da tendência de longo prazo.', marketCapVsFairValue),
  def('dominance', 'Dominância', 'Parte da capitalização total que pertence ao BTC, ao ETH e às stablecoins.', dominance),
  def('altcoin-market-capitalizations', 'Capitalização das altcoins', 'Capitalização total, sem o BTC (TOTAL2) e sem o BTC nem o ETH (TOTAL3), desde 2017.', altcoinCaps),
  def('portfolios-weighted-by-market-cap', 'Carteiras ponderadas pela capitalização', 'Uma carteira com as 10 maiores moedas, ponderada pela capitalização ou com pesos iguais, comparada com ter só BTC.', capWeightedPortfolios),
  def('heatmap', 'Mapa de retornos', 'Retorno das maiores moedas em 1, 7, 30 e 90 dias e num ano, e a distância ao máximo histórico. Azul: subida; vermelho: descida.', returnsHeatmap),
  def('market-capitalization-hypotheticals', 'E se a capitalização fosse outra?', 'O preço de cada moeda se tivesse a capitalização do ETH, do BTC ou de 1 bilião de dólares, e quantas vezes teria de multiplicar para chegar à do BTC.', hypotheticals),
];
