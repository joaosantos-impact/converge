import type { MetricOutput, Pane } from '../chart-spec';
import { last, sma, TS, zip } from '../math/time-series';
import { area, bars, line } from './helpers';
import type { AssetScope, MetricContext, MetricDef } from './types';

const time = (panes: Pane[], stats: MetricOutput['stats'] = []): MetricOutput => ({ chart: { kind: 'time', xType: 'date', panes }, stats });
const today = (label: string, s: TS, format: 'num' | 'pct' | 'usd' | 'compact') => ({ label, value: last(s)?.v ?? null, format });
const pricePane = (p: TS): Pane => ({ height: 2, yScale: 'log', format: 'usd', series: [line('Preço', p, { color: 'ink' })] });

function def(slug: string, title: string, category: string, subcategory: string, assets: AssetScope, description: string, compute: (ctx: MetricContext) => Promise<MetricOutput>): MetricDef {
  return { slug, title, category, subcategory, assets, description, compute };
}

async function nftPageviews(ctx: MetricContext): Promise<MetricOutput> {
  const views = await ctx.series('wiki.nft');
  const avg = sma(views, 7);
  return time([{ height: 1, yScale: 'log', format: 'compact', series: [line('Visitas por dia', views, { color: 's1', hidden: true }), line('Média de 7 dias', avg, { color: 's1' })] }], [today('Média de 7 dias', avg, 'compact')]);
}

async function transfersToExchanges(ctx: MetricContext): Promise<MetricOutput> {
  const p = await ctx.price(ctx.asset);
  const units = sma(await ctx.series(`cm.${ctx.asset}.FlowInExNtv`), 7);
  const usd = zip(units, p, (a, b) => a * b);
  return time(
    [pricePane(p), { height: 1, yScale: 'linear', format: 'compact', title: 'Unidades', series: [area('Entradas (média de 7 dias)', units, 's1')] }, { height: 1, yScale: 'log', format: 'usd', title: 'Em USD', series: [line('Entradas em USD', usd, { color: 's2' })] }],
    [today('Unidades por dia', units, 'compact'), today('USD por dia', usd, 'usd')],
  );
}

async function longShortPercent(ctx: MetricContext): Promise<MetricOutput> {
  const long = await ctx.series(`bnf.${ctx.asset}usdt.longPct`);
  const short: TS = { t: long.t, v: long.v.map((v) => 100 - v) };
  const series = [bars('Contas em long', long, 's1'), line('Contas em short', short, { color: 's8' })];
  return time([{ height: 1, yScale: 'linear', format: 'pct', series, hlines: [{ y: 50 }], yDomain: [0, 100] }], [today('Long', long, 'pct'), today('Short', short, 'pct')]);
}

async function coinbaseRank(ctx: MetricContext): Promise<MetricOutput> {
  const overall = await ctx.series('apple.overall.coinbase');
  const finance = await ctx.series('apple.finance.coinbase');
  const series = [line('Finanças', finance, { color: 's1', style: 'dots' }), line('Geral', overall, { color: 's2', style: 'dots' })];
  return {
    ...time([{ height: 1, yScale: 'linear', format: 'num', series, yDomain: [200, 1] }], [today('Finanças hoje', finance, 'num'), today('Geral hoje', overall, 'num')]),
    notes: ['Posição na tabela de apps gratuitas da App Store dos EUA (1 = primeiro lugar). A Apple só publica a tabela do dia, por isso o histórico começa na primeira recolha; um dia sem ponto quer dizer que a app estava fora do top 100.'],
  };
}

export const cryptoExtraMetrics: MetricDef[] = [
  def('wikipedia-nft-pageviews', 'Visitas à Wikipedia sobre NFT', 'NFT', 'Atenção', 'none', 'Visitas diárias à página "Non-fungible token" da Wikipedia em inglês, com a média de 7 dias. Mede o interesse do público por NFT.', nftPageviews),
  def('transfers-to-exchanges', 'Entradas nas exchanges', 'On-chain', 'Exchanges', 'btc-eth', 'Moedas enviadas por dia para endereços de exchanges conhecidas (média de 7 dias), em unidades e em USD. Subidas fortes costumam anteceder vendas.', transfersToExchanges),
  def('long-short-percent', 'Percentagem de contas long e short', 'Derivados', 'Futuros', 'btc-eth', 'Percentagem das contas com posição nos perpétuos USDT da Binance que estão em long e em short. A Binance só dá os últimos 30 dias; o histórico cresce a partir do início da recolha.', longShortPercent),
  def('app-ranking-coinbase', 'Posição da app da Coinbase', 'Social', 'Lojas de apps', 'none', 'Posição da app da Coinbase nas tabelas de apps gratuitas da App Store dos EUA (geral e Finanças). Subidas para o topo têm coincidido com a entrada de novos investidores de retalho.', coinbaseRank),
];
