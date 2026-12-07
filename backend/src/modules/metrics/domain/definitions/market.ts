import { CM_PRICE_ASSETS } from '../../../market-data/domain/assets';
import { align, ema, last, lagDays, logReturns, map, rollingCorr, rollingStd, sma, TS, zip } from '../math/time-series';
import type { MetricContext, MetricDef } from './types';
import { area, line, riskColoredPrice, STABLECOINS } from './helpers';
import type { Line } from '../chart-spec';

const ALTS = CM_PRICE_ASSETS.filter((a) => a !== 'btc' && !STABLECOINS.has(a));

/** For each day, the % of assets for which `test` holds (only days with ≥ minAssets assets with a value). */
async function breadth(ctx: MetricContext, assets: string[], test: (a: string, p: TS) => Promise<TS>, minAssets = 10): Promise<TS> {
  const yes = new Map<number, number>();
  const n = new Map<number, number>();
  for (const a of assets) {
    const p = await ctx.price(a);
    if (p.t.length === 0) continue;
    const s = await test(a, p);
    s.t.forEach((d, i) => {
      const v = s.v[i];
      if (!Number.isFinite(v)) return;
      n.set(d, (n.get(d) ?? 0) + 1);
      if (v > 0) yes.set(d, (yes.get(d) ?? 0) + 1);
    });
  }
  const t = [...n.keys()].filter((d) => n.get(d)! >= minAssets).sort((a, b) => a - b);
  return { t, v: t.map((d) => ((yes.get(d) ?? 0) / n.get(d)!) * 100) };
}

/** Rolling correlation of daily log returns over the days both series trade. */
function corr(a: TS, b: TS, n: number): TS {
  const j = align(a, b);
  const ra = logReturns({ t: j.t, v: j.a });
  const rb = logReturns({ t: j.t, v: j.b });
  return rollingCorr(j.t, ra.v, rb.v, n);
}

export const marketMetrics: MetricDef[] = [
  {
    slug: 'above-below-ma',
    title: 'Moedas acima da média de 20 semanas',
    category: 'Preço',
    subcategory: 'Amplitude de mercado',
    assets: 'none',
    description: `Percentagem das ${ALTS.length + 1} moedas que acompanhamos (sem stablecoins) cujo preço está acima da sua média de 20 semanas. Só conta dias com pelo menos 10 moedas com histórico suficiente.`,
    async compute(ctx) {
      const s = await breadth(ctx, ['btc', ...ALTS], async (_a, p) => zip(p, sma(p, 140), (x, m) => x - m));
      return {
        chart: { kind: 'time', xType: 'date', panes: [{ height: 1, yScale: 'linear', format: 'pct', yDomain: [0, 100], series: [area('Acima da SMA 20s', s, 's1')], hlines: [{ y: 50 }] }] },
        stats: [{ label: 'Hoje', value: last(s)?.v ?? null, format: 'pct' }],
      };
    },
  },
  {
    slug: 'altcoin-season-index',
    title: 'Índice de época das altcoins',
    category: 'Preço',
    subcategory: 'Amplitude de mercado',
    assets: 'none',
    description:
      'Percentagem das altcoins que acompanhamos com melhor retorno a 90 dias do que o BTC. Acima de 75 é tradicionalmente "época das altcoins"; abaixo de 25, "época do Bitcoin".',
    async compute(ctx) {
      const btc = await ctx.price('btc');
      const btc90 = zip(btc, lagDays(btc, 90), (a, b) => a / b);
      const s = await breadth(ctx, ALTS, async (_a, p) => {
        const r = zip(p, lagDays(p, 90), (a, b) => a / b);
        return zip(r, btc90, (a, b) => a - b);
      });
      const sm = ema(s, 7);
      return {
        chart: {
          kind: 'time',
          xType: 'date',
          panes: [{ height: 1, yScale: 'linear', format: 'num', yDomain: [0, 100], series: [riskColoredPrice('Índice (EMA 7)', sm, map(sm, (v) => v / 100), ['época do bitcoin', 'época das altcoins'])], hlines: [{ y: 75 }, { y: 25 }] }],
        },
        stats: [{ label: 'Hoje', value: last(sm)?.v ?? null, format: 'num' }],
      };
    },
  },
  {
    slug: 'volatility',
    title: 'Volatilidade',
    category: 'Preço',
    subcategory: 'Outros',
    assets: 'crypto',
    description: 'Desvio-padrão dos retornos diários (logarítmicos) em janelas de 30 e 90 dias, anualizado (× √365).',
    async compute(ctx) {
      const p = await ctx.price(ctx.asset);
      const r = logReturns(p);
      const vol = (n: number) => map(rollingStd(r, n), (v) => v * Math.sqrt(365) * 100);
      const v30 = vol(30);
      return {
        chart: {
          kind: 'time',
          xType: 'date',
          panes: [
            { height: 3, yScale: 'log', format: 'usd', series: [line('Preço', p, { color: 'ink' })] },
            { height: 2, yScale: 'linear', format: 'pct', series: [line('30 dias', v30, { color: 's1' }), line('90 dias', vol(90), { color: 's2' })] },
          ],
        },
        stats: [{ label: 'Volatilidade 30d', value: last(v30)?.v ?? null, format: 'pct' }],
      };
    },
  },
  {
    slug: 'correlation-coefficients',
    title: 'Correlação com outros mercados',
    category: 'Preço',
    subcategory: 'Outros',
    assets: 'btc-eth',
    description: 'Correlação de 90 dias de negociação entre os retornos diários do ativo e os do S&P 500, do ouro e do índice do dólar (DXY). Usa só os dias em que ambos negoceiam.',
    async compute(ctx) {
      const p = await ctx.price(ctx.asset);
      const refs: [string, string, Line['color']][] = [
        ['yahoo.gspc.close', 'S&P 500', 's1'],
        ['yahoo.gold.close', 'Ouro', 's2'],
        ['yahoo.dxy.close', 'DXY', 's3'],
      ];
      const series: Line[] = [];
      const stats = [];
      for (const [id, label, color] of refs) {
        const c = corr(p, await ctx.series(id), 90);
        series.push(line(label, c, { color }));
        stats.push({ label, value: last(c)?.v ?? null, format: 'num' as const });
      }
      return { chart: { kind: 'time', xType: 'date', panes: [{ height: 1, yScale: 'linear', format: 'num', yDomain: [-1, 1], series, hlines: [{ y: 0 }] }] }, stats };
    },
  },
  {
    slug: 'btc-vs-dxy',
    title: 'BTC e o índice do dólar',
    category: 'Preço',
    subcategory: 'Outros',
    assets: 'none',
    description: 'O preço do BTC e o DXY (o dólar contra um cabaz de moedas), em gráficos separados com o mesmo eixo de tempo. Um dólar mais fraco tem coincidido com subidas do BTC.',
    async compute(ctx) {
      const p = await ctx.price('btc');
      const d = await ctx.series('yahoo.dxy.close');
      const from = p.t[0] ?? 0;
      const dd = { t: d.t.filter((x) => x >= from), v: d.v.filter((_, i) => d.t[i] >= from) };
      return {
        chart: {
          kind: 'time',
          xType: 'date',
          panes: [
            { height: 1, yScale: 'log', format: 'usd', title: 'BTC', series: [line('BTC', p, { color: 'ink' })] },
            { height: 1, yScale: 'linear', format: 'num', title: 'DXY', series: [line('DXY', dd, { color: 's2' })] },
          ],
        },
        stats: [{ label: 'DXY', value: last(d)?.v ?? null, format: 'num' }],
      };
    },
  },
  {
    slug: 'does-it-bleed',
    title: 'Preço em BTC',
    category: 'Preço',
    subcategory: 'Outros',
    assets: 'altcoin',
    description: 'O preço do ativo em BTC. Se desce de forma persistente, o ativo está a perder valor face ao Bitcoin ("sangra").',
    async compute(ctx) {
      const r = zip(await ctx.price(ctx.asset), await ctx.price('btc'), (a, b) => a / b);
      return {
        chart: { kind: 'time', xType: 'date', panes: [{ height: 1, yScale: 'log', format: 'num', series: [line(`${ctx.asset.toUpperCase()}/BTC`, r, { color: 's1' }), line('SMA 20 semanas', sma(r, 140), { color: 's2', dash: true })] }] },
        stats: [{ label: `${ctx.asset.toUpperCase()}/BTC`, value: last(r)?.v ?? null, format: 'num' }],
      };
    },
  },
  {
    slug: 'fear-greed-index',
    title: 'Fear & Greed',
    category: 'Social',
    subcategory: 'Sentimento',
    assets: 'none',
    description: 'O índice Fear & Greed da alternative.me (0 = medo extremo, 100 = ganância extrema), com a média de 90 dias.',
    async compute(ctx) {
      const f = await ctx.series('alt.fng');
      const m = sma(f, 90);
      return {
        chart: {
          kind: 'time',
          xType: 'date',
          panes: [
            { height: 3, yScale: 'log', format: 'usd', series: [riskColoredPrice('BTC (cor = Fear & Greed)', await ctx.price('btc'), map(f, (v) => v / 100), ['medo', 'ganância'])] },
            { height: 2, yScale: 'linear', format: 'num', yDomain: [0, 100], series: [line('Diário', f, { color: 'muted', width: 1 }), line('Média 90 dias', m, { color: 's1' })], hlines: [{ y: 25 }, { y: 75 }] },
          ],
        },
        stats: [
          { label: 'Hoje', value: last(f)?.v ?? null, format: 'num' },
          { label: 'Média 90 dias', value: last(m)?.v ?? null, format: 'num' },
        ],
      };
    },
  },
  {
    slug: 'ssr',
    title: 'Stablecoin supply ratio',
    category: 'Preço',
    subcategory: 'Outros',
    assets: 'none',
    description: 'Market cap do BTC dividido pela oferta total de stablecoins (DefiLlama). Baixo quando há muita liquidez em stablecoins face ao BTC.',
    async compute(ctx) {
      const r = zip(await ctx.series('cm.btc.CapMrktCurUSD'), await ctx.series('llama.stablecoins.totalUsd'), (a, b) => a / b);
      return {
        chart: { kind: 'time', xType: 'date', panes: [{ height: 1, yScale: 'log', format: 'num', series: [line('SSR', r, { color: 's1' })] }] },
        stats: [{ label: 'Hoje', value: last(r)?.v ?? null, format: 'num' }],
      };
    },
  },
  {
    slug: 'futures-open-interest',
    title: 'Open interest de futuros',
    category: 'Derivados',
    subcategory: 'Futuros',
    assets: 'btc-eth',
    description: 'Open interest dos perpétuos USDT da Binance, em USD. A Binance só dá os últimos 30 dias, por isso o histórico cresce a partir do início da recolha.',
    async compute(ctx) {
      const oi = await ctx.series(`bnf.${ctx.asset}usdt.oiUsd`);
      return {
        chart: { kind: 'time', xType: 'date', panes: [{ height: 1, yScale: 'linear', format: 'usd', series: [area('Open interest', oi, 's1')] }] },
        stats: [{ label: 'Hoje', value: last(oi)?.v ?? null, format: 'usd' }],
      };
    },
  },
  {
    slug: 'long-short-ratios',
    title: 'Rácio long/short',
    category: 'Derivados',
    subcategory: 'Futuros',
    assets: 'btc-eth',
    description: 'Contas em long a dividir por contas em short nos perpétuos da Binance, e o mesmo rácio por posição entre os maiores traders.',
    async compute(ctx) {
      const a = await ctx.series(`bnf.${ctx.asset}usdt.lsRatio`);
      const b = await ctx.series(`bnf.${ctx.asset}usdt.topLsRatio`);
      return {
        chart: { kind: 'time', xType: 'date', panes: [{ height: 1, yScale: 'linear', format: 'ratio', series: [line('Todas as contas', a, { color: 's1' }), line('Maiores traders (posições)', b, { color: 's2' })], hlines: [{ y: 1 }] }] },
        stats: [{ label: 'Todas as contas', value: last(a)?.v ?? null, format: 'ratio' }],
      };
    },
  },
  {
    slug: 'options-open-interest',
    title: 'Open interest de opções',
    category: 'Derivados',
    subcategory: 'Opções',
    assets: 'btc-eth',
    description: 'Open interest das opções na Deribit, em USD. Registado uma vez por dia a partir do início da recolha.',
    async compute(ctx) {
      const oi = await ctx.series(`deribit.${ctx.asset}.optionsOiUsd`);
      return {
        chart: { kind: 'time', xType: 'date', panes: [{ height: 1, yScale: 'linear', format: 'usd', series: [area('Open interest', oi, 's1')] }] },
        stats: [{ label: 'Hoje', value: last(oi)?.v ?? null, format: 'usd' }],
      };
    },
  },
  {
    slug: 'wikipedia-page-views',
    title: 'Visitas à Wikipedia',
    category: 'Social',
    subcategory: 'Atenção',
    assets: 'none',
    description: 'Visitas diárias às páginas da Wikipedia em inglês (média de 7 dias). Picos de atenção do público têm coincidido com fases eufóricas.',
    async compute(ctx) {
      const pages: [string, string, Line['color']][] = [
        ['bitcoin', 'Bitcoin', 's1'],
        ['ethereum', 'Ethereum', 's2'],
        ['cryptocurrency', 'Cryptocurrency', 's3'],
        ['blockchain', 'Blockchain', 's4'],
        ['nft', 'NFT', 's5'],
      ];
      const series: Line[] = [];
      for (const [id, label, color] of pages) series.push(line(label, sma(await ctx.series(`wiki.${id}`), 7), { color, hidden: id !== 'bitcoin' && id !== 'ethereum' }));
      return { chart: { kind: 'time', xType: 'date', panes: [{ height: 1, yScale: 'log', format: 'compact', series }] } };
    },
  },
];
