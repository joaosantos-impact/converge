import { HALVINGS } from '../math/cycles';
import { crossings } from '../math/indicators';
import { last, map, rollingSum, sma, TS, zip } from '../math/time-series';
import { mctc, mvrvZ, puell, realisedCap, thermocap } from '../risk-models';
import { area, bars, line } from './helpers';
import type { MetricDef } from './types';
import type { MetricOutput, Pane } from '../chart-spec';

const CAT = 'On-chain';

const priceTop = (p: TS): Pane => ({ height: 3, yScale: 'log', format: 'usd', series: [line('Preço', p, { color: 'ink' })] });
const out = (panes: Pane[], stats: MetricOutput['stats'] = []): MetricOutput => ({ chart: { kind: 'time', xType: 'date', panes }, stats });
const stat = (label: string, s: TS, format: 'usd' | 'num' | 'multiple' | 'pct' | 'compact' = 'num') => ({ label, value: last(s)?.v ?? null, format });

export const onchainMetrics: MetricDef[] = [
  {
    slug: 'mvrv',
    title: 'MVRV',
    category: CAT,
    subcategory: 'Avaliação',
    assets: 'btc-eth',
    description: 'Market cap dividido pela realised cap (o valor de cada moeda ao preço do último movimento on-chain). Acima de 1, o detentor médio está em lucro.',
    async compute(ctx) {
      const { mvrv } = await realisedCap(ctx, ctx.asset);
      return out([priceTop(await ctx.price(ctx.asset)), { height: 2, yScale: 'log', format: 'multiple', series: [line('MVRV', mvrv, { color: 's1' })], hlines: [{ y: 1 }] }], [stat('MVRV', mvrv, 'multiple')]);
    },
  },
  {
    slug: 'mvrv-z-score',
    title: 'MVRV Z-Score',
    category: CAT,
    subcategory: 'Avaliação',
    assets: 'btc',
    description:
      '(Market cap − realised cap) dividido pelo desvio-padrão do market cap até essa data. Valores acima de 7 coincidiram com topos de ciclo; abaixo de 0, com fundos.',
    async compute(ctx) {
      const z = await mvrvZ(ctx);
      return out([priceTop(await ctx.price('btc')), { height: 2, yScale: 'linear', format: 'num', series: [line('Z-Score', z, { color: 's1' })], hlines: [{ y: 0 }, { y: 7 }] }], [stat('Z-Score', z)]);
    },
  },
  {
    slug: 'nupl',
    title: 'NUPL (lucro/prejuízo não realizado)',
    category: CAT,
    subcategory: 'Avaliação',
    assets: 'btc-eth',
    description: '1 − realised cap / market cap: a fração do valor de mercado que é lucro não realizado. Negativo quando o detentor médio está em prejuízo.',
    async compute(ctx) {
      const { mvrv } = await realisedCap(ctx, ctx.asset);
      const n = map(mvrv, (x) => 1 - 1 / x);
      return out([priceTop(await ctx.price(ctx.asset)), { height: 2, yScale: 'linear', format: 'num', series: [area('NUPL', n, 's1')], hlines: [{ y: 0 }, { y: 0.75 }] }], [stat('NUPL', n)]);
    },
  },
  {
    slug: 'puell-multiple',
    title: 'Puell Multiple',
    category: CAT,
    subcategory: 'Mineração',
    assets: 'btc',
    description: 'Emissão diária em USD dividida pela sua média de 365 dias. Mede quanto os mineiros ganham face ao último ano.',
    async compute(ctx) {
      const p = await puell(ctx);
      return out([priceTop(await ctx.price('btc')), { height: 2, yScale: 'log', format: 'multiple', series: [line('Puell', p, { color: 's1' })], hlines: [{ y: 1 }] }], [stat('Puell', p, 'multiple')]);
    },
  },
  {
    slug: 'stock-to-flow',
    title: 'Stock-to-flow',
    category: CAT,
    subcategory: 'Oferta',
    assets: 'btc',
    description: 'Oferta em circulação dividida pela emissão anual (soma de 365 dias). Mede a escassez; duplica aproximadamente em cada halving.',
    async compute(ctx) {
      const sply = await ctx.series('cm.btc.SplyCur');
      const iss = rollingSum(await ctx.series('cm.btc.IssTotNtv'), 365);
      const s2f = zip(sply, iss, (a, b) => a / b);
      return out(
        [priceTop(await ctx.price('btc')), { height: 2, yScale: 'log', format: 'num', series: [line('Stock-to-flow', s2f, { color: 's1' })], markers: HALVINGS.map((x) => ({ x, label: 'Halving', tone: 'neutral' as const })) }],
        [stat('S2F', s2f)],
      );
    },
  },
  {
    slug: 'issuance',
    title: 'Emissão diária',
    category: CAT,
    subcategory: 'Oferta',
    assets: 'btc-eth',
    description: 'Novas moedas emitidas por dia (média de 7 dias), em unidades nativas e em USD.',
    async compute(ctx) {
      const n = sma(await ctx.series(`cm.${ctx.asset}.IssTotNtv`), 7);
      const u = sma(await ctx.series(`cm.${ctx.asset}.IssTotUSD`), 7);
      return out(
        [
          { height: 1, yScale: 'log', format: 'num', title: 'Unidades nativas', series: [line('Emissão', n, { color: 's1' })] },
          { height: 1, yScale: 'log', format: 'usd', title: 'USD', series: [line('Emissão (USD)', u, { color: 's2' })] },
        ],
        [stat('Hoje', n), stat('Hoje (USD)', u, 'usd')],
      );
    },
  },
  {
    slug: 'supply-eth-btc',
    title: 'Oferta em circulação',
    category: CAT,
    subcategory: 'Oferta',
    assets: 'btc-eth',
    description: 'Moedas em circulação ao longo do tempo.',
    async compute(ctx) {
      const s = await ctx.series(`cm.${ctx.asset}.SplyCur`);
      return out([{ height: 1, yScale: 'linear', format: 'compact', series: [area('Oferta', s, 's1')] }], [stat('Oferta', s, 'compact')]);
    },
  },
  {
    slug: 'address-activity',
    title: 'Endereços ativos e com saldo',
    category: CAT,
    subcategory: 'Atividade',
    assets: 'btc-eth',
    description: 'Endereços que enviaram ou receberam numa dada data (média de 7 dias) e endereços com saldo positivo.',
    async compute(ctx) {
      const act = sma(await ctx.series(`cm.${ctx.asset}.AdrActCnt`), 7);
      const bal = await ctx.series(`cm.${ctx.asset}.AdrBalCnt`);
      return out(
        [
          { height: 1, yScale: 'log', format: 'compact', title: 'Ativos (média 7 dias)', series: [line('Endereços ativos', act, { color: 's1' })] },
          { height: 1, yScale: 'log', format: 'compact', title: 'Com saldo', series: [line('Endereços com saldo', bal, { color: 's2' })] },
        ],
        [stat('Ativos', act, 'compact'), stat('Com saldo', bal, 'compact')],
      );
    },
  },
  {
    slug: 'transfer-count-statistics',
    title: 'Transações e transferências',
    category: CAT,
    subcategory: 'Atividade',
    assets: 'btc-eth',
    description: 'Número diário de transações e de transferências (média de 7 dias). Uma transação pode ter várias transferências.',
    async compute(ctx) {
      const tx = sma(await ctx.series(`cm.${ctx.asset}.TxCnt`), 7);
      const tf = sma(await ctx.series(`cm.${ctx.asset}.TxTfrCnt`), 7);
      return out([{ height: 1, yScale: 'log', format: 'compact', series: [line('Transações', tx, { color: 's1' }), line('Transferências', tf, { color: 's2' })] }], [stat('Transações', tx, 'compact')]);
    },
  },
  {
    slug: 'transaction-fees',
    title: 'Comissões de transação',
    category: CAT,
    subcategory: 'Atividade',
    assets: 'btc-eth',
    description: 'Total pago em comissões por dia, em USD (média de 7 dias), e a comissão média por transação.',
    async compute(ctx) {
      const f = await ctx.series(`cm.${ctx.asset}.FeeTotNtv`);
      const p = await ctx.price(ctx.asset);
      const usd = sma(zip(f, p, (a, b) => a * b), 7);
      const per = zip(usd, sma(await ctx.series(`cm.${ctx.asset}.TxCnt`), 7), (a, b) => a / b);
      return out(
        [
          { height: 1, yScale: 'log', format: 'usd', title: 'Total por dia', series: [line('Comissões', usd, { color: 's1' })] },
          { height: 1, yScale: 'log', format: 'usd', title: 'Por transação', series: [line('Comissão média', per, { color: 's2' })] },
        ],
        [stat('Por dia', usd, 'usd'), stat('Por transação', per, 'usd')],
      );
    },
  },
  {
    slug: 'block',
    title: 'Blocos por dia',
    category: CAT,
    subcategory: 'Atividade',
    assets: 'btc-eth',
    description: 'Blocos produzidos por dia (média de 7 dias). No BTC o alvo é 144 por dia.',
    async compute(ctx) {
      const b = sma(await ctx.series(`cm.${ctx.asset}.BlkCnt`), 7);
      return out([{ height: 1, yScale: 'linear', format: 'num', series: [line('Blocos', b, { color: 's1' })], hlines: ctx.asset === 'btc' ? [{ y: 144, label: 'Alvo' }] : [] }], [stat('Hoje', b)]);
    },
  },
  {
    slug: 'hash-rate',
    title: 'Hash rate',
    category: CAT,
    subcategory: 'Mineração',
    assets: 'btc',
    description: 'Poder de computação da rede (média de 7 dias), em TH/s.',
    async compute(ctx) {
      const h = sma(await ctx.series('cm.btc.HashRate'), 7);
      return out([priceTop(await ctx.price('btc')), { height: 2, yScale: 'log', format: 'compact', series: [line('Hash rate', h, { color: 's1' })] }], [stat('Hash rate', h, 'compact')]);
    },
  },
  {
    slug: 'hash-ribbons',
    title: 'Hash ribbons',
    category: CAT,
    subcategory: 'Mineração',
    assets: 'btc',
    description:
      'Médias de 30 e 60 dias do hash rate. Quando a de 30 desce abaixo da de 60, os mineiros estão a capitular; quando volta a cruzar acima, a capitulação terminou (marcado como "Recuperação").',
    async compute(ctx) {
      const h = await ctx.series('cm.btc.HashRate');
      const a = sma(h, 30);
      const b = sma(h, 60);
      const x = crossings(h.t, a.v, b.v);
      return out([
        { ...priceTop(await ctx.price('btc')), markers: x.filter((c) => c.dir === 1).map((c) => ({ x: c.t, label: 'Recuperação', tone: 'up' as const })) },
        { height: 2, yScale: 'log', format: 'compact', series: [line('SMA 30', a, { color: 's1' }), line('SMA 60', b, { color: 's2' })] },
      ]);
    },
  },
  {
    slug: 'hash-over-price',
    title: 'Hash rate por dólar',
    category: CAT,
    subcategory: 'Mineração',
    assets: 'btc',
    description: 'Hash rate dividido pelo preço. Sobe quando a rede cresce mais depressa do que o preço, o que aperta as margens dos mineiros.',
    async compute(ctx) {
      const r = zip(sma(await ctx.series('cm.btc.HashRate'), 7), await ctx.price('btc'), (a, b) => a / b);
      return out([priceTop(await ctx.price('btc')), { height: 2, yScale: 'log', format: 'num', series: [line('Hash rate / preço', r, { color: 's1' })] }], [stat('Hoje', r)]);
    },
  },
  {
    slug: 'miner-revenue',
    title: 'Receita dos mineiros',
    category: CAT,
    subcategory: 'Mineração',
    assets: 'btc',
    description: 'Receita diária dos mineiros em USD (emissão + comissões, média de 7 dias) e a parte que vem de comissões.',
    async compute(ctx) {
      const iss = await ctx.series('cm.btc.IssTotUSD');
      const fee = zip(await ctx.series('cm.btc.FeeTotNtv'), await ctx.price('btc'), (a, b) => a * b);
      const rev = sma(zip(iss, fee, (a, b) => a + b), 7);
      const share = zip(sma(fee, 7), rev, (a, b) => (a / b) * 100);
      return out(
        [
          { height: 2, yScale: 'log', format: 'usd', title: 'Receita por dia', series: [line('Receita', rev, { color: 's1' })] },
          { height: 1, yScale: 'linear', format: 'pct', title: 'Parte das comissões', series: [area('Comissões / receita', share, 's2')] },
        ],
        [stat('Receita', rev, 'usd'), stat('Comissões', share, 'pct')],
      );
    },
  },
  {
    slug: 'mcap-thermocap',
    title: 'Market cap / thermocap',
    category: CAT,
    subcategory: 'Avaliação',
    assets: 'btc',
    description: 'Market cap dividido pelo total acumulado pago aos mineiros (thermocap). Compara o valor de mercado com o que custou proteger a rede.',
    async compute(ctx) {
      const r = await mctc(ctx);
      return out([priceTop(await ctx.price('btc')), { height: 2, yScale: 'log', format: 'multiple', series: [line('Market cap / thermocap', r, { color: 's1' })] }], [stat('Hoje', r, 'multiple')]);
    },
  },
  {
    slug: 'rcap-thermocap',
    title: 'Realised cap / thermocap',
    category: CAT,
    subcategory: 'Avaliação',
    assets: 'btc',
    description: 'Realised cap dividida pelo thermocap.',
    async compute(ctx) {
      const { rcap } = await realisedCap(ctx, 'btc');
      const r = zip(rcap, await thermocap(ctx), (a, b) => a / b);
      return out([priceTop(await ctx.price('btc')), { height: 2, yScale: 'log', format: 'multiple', series: [line('Realised cap / thermocap', r, { color: 's1' })] }], [stat('Hoje', r, 'multiple')]);
    },
  },
  {
    slug: 'exchange-supply',
    title: 'Oferta nas exchanges',
    category: CAT,
    subcategory: 'Exchanges',
    assets: 'btc-eth',
    description: 'Moedas em endereços de exchanges conhecidas, e a percentagem da oferta total que representam.',
    async compute(ctx) {
      const ex = await ctx.series(`cm.${ctx.asset}.SplyExNtv`);
      const pct = zip(ex, await ctx.series(`cm.${ctx.asset}.SplyCur`), (a, b) => (a / b) * 100);
      return out(
        [
          { height: 1, yScale: 'linear', format: 'compact', title: 'Unidades', series: [area('Nas exchanges', ex, 's1')] },
          { height: 1, yScale: 'linear', format: 'pct', title: '% da oferta', series: [line('% da oferta', pct, { color: 's2' })] },
        ],
        [stat('% da oferta', pct, 'pct')],
      );
    },
  },
  {
    slug: 'exchange-flow',
    title: 'Fluxo líquido das exchanges',
    category: CAT,
    subcategory: 'Exchanges',
    assets: 'btc-eth',
    description: 'Entradas menos saídas das exchanges por dia (média de 7 dias). Positivo: moedas a entrar nas exchanges (potencial venda).',
    async compute(ctx) {
      const net = sma(zip(await ctx.series(`cm.${ctx.asset}.FlowInExNtv`), await ctx.series(`cm.${ctx.asset}.FlowOutExNtv`), (a, b) => a - b), 7);
      return out([priceTop(await ctx.price(ctx.asset)), { height: 2, yScale: 'linear', format: 'compact', series: [bars('Fluxo líquido', net)], hlines: [{ y: 0 }] }], [stat('Hoje', net, 'compact')]);
    },
  },
  {
    slug: 'transfer-volume',
    title: 'Volume transferido on-chain',
    category: CAT,
    subcategory: 'Atividade',
    assets: 'btc',
    description: 'Valor estimado transferido on-chain por dia, em USD (média de 7 dias; estimativa da blockchain.com, que exclui troco).',
    async compute(ctx) {
      const v = sma(await ctx.series('bc.btc.txVolumeUsd'), 7);
      return out([{ height: 1, yScale: 'log', format: 'usd', series: [line('Volume', v, { color: 's1' })] }], [stat('Hoje', v, 'usd')]);
    },
  },
  {
    slug: 'nvt',
    title: 'NVT signal',
    category: CAT,
    subcategory: 'Avaliação',
    assets: 'btc',
    description: 'Market cap dividido pela média de 90 dias do volume transferido on-chain. É o "preço/lucro" da rede: alto quando o valor cresce mais do que o uso.',
    async compute(ctx) {
      const r = zip(await ctx.series('cm.btc.CapMrktCurUSD'), sma(await ctx.series('bc.btc.txVolumeUsd'), 90), (a, b) => a / b);
      return out([priceTop(await ctx.price('btc')), { height: 2, yScale: 'log', format: 'num', series: [line('NVT signal', r, { color: 's1' })] }], [stat('Hoje', r)]);
    },
  },
  {
    slug: 'rvts',
    title: 'RVT (realised cap / volume)',
    category: CAT,
    subcategory: 'Avaliação',
    assets: 'btc',
    description: 'Realised cap dividida pela média de 28 dias do volume transferido on-chain.',
    async compute(ctx) {
      const { rcap } = await realisedCap(ctx, 'btc');
      const r = zip(rcap, sma(await ctx.series('bc.btc.txVolumeUsd'), 28), (a, b) => a / b);
      return out([priceTop(await ctx.price('btc')), { height: 2, yScale: 'log', format: 'num', series: [line('RVT', r, { color: 's1' })] }], [stat('Hoje', r)]);
    },
  },
  {
    slug: 'velocity',
    title: 'Velocidade',
    category: CAT,
    subcategory: 'Atividade',
    assets: 'btc',
    description: 'Volume transferido on-chain nos últimos 365 dias dividido pelo market cap: quantas vezes, num ano, cada moeda mudou de mãos.',
    async compute(ctx) {
      const r = zip(rollingSum(await ctx.series('bc.btc.txVolumeUsd'), 365), await ctx.series('cm.btc.CapMrktCurUSD'), (a, b) => a / b);
      return out([{ height: 1, yScale: 'linear', format: 'num', series: [line('Velocidade', r, { color: 's1' })] }], [stat('Hoje', r)]);
    },
  },
];
