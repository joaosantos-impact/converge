import { bollinger, crossings, macd, rsi } from '../math/indicators';
import { computeRisk } from '../math/risk';
import { ema, last, sma, TS, zip } from '../math/time-series';
import { band, bars, line, riskColoredPrice } from './helpers';
import type { MetricDef } from './types';

const CAT = 'Preço';
const MA = 'Médias móveis';
const TA = 'Análise técnica';

const ratio = (a: TS, b: TS) => zip(a, b, (x, y) => x / y);

export const maTaMetrics: MetricDef[] = [
  {
    slug: 'moving-averages',
    title: 'Médias móveis de 20, 50, 100 e 200 semanas',
    category: CAT,
    subcategory: MA,
    assets: 'crypto-tradfi',
    description: 'Médias simples do preço diário, com janelas de 140, 350, 700 e 1400 dias (20, 50, 100 e 200 semanas).',
    async compute(ctx) {
      const p = await ctx.price(ctx.asset);
      const w = [20, 50, 100, 200];
      return {
        chart: {
          kind: 'time',
          xType: 'date',
          panes: [
            {
              height: 1,
              yScale: 'log',
              format: 'usd',
              series: [
                line('Preço', p, { color: 'ink' }),
                ...w.map((n, i) => line(`SMA ${n} semanas`, sma(p, n * 7), { color: (['s1', 's2', 's3', 's4'] as const)[i] })),
              ],
            },
          ],
        },
        stats: w.map((n) => ({ label: `Preço / SMA ${n}s`, value: last(ratio(p, sma(p, n * 7)))?.v ?? null, format: 'multiple' as const })),
      };
    },
  },
  {
    slug: 'bull-market-support-band',
    title: 'Banda de suporte do mercado em alta',
    category: CAT,
    subcategory: MA,
    assets: 'crypto-tradfi',
    description: 'A banda entre a média simples de 20 semanas e a média exponencial de 21 semanas. Em mercados em alta o preço tende a manter-se acima dela.',
    async compute(ctx) {
      const p = await ctx.price(ctx.asset);
      const s = sma(p, 140);
      const e = ema(p, 147);
      const lo = zip(s, e, Math.min);
      const hi = zip(s, e, Math.max);
      return {
        chart: { kind: 'time', xType: 'date', panes: [{ height: 1, yScale: 'log', format: 'usd', series: [band('Banda (SMA 20s / EMA 21s)', lo, hi, 's2'), line('Preço', p, { color: 'ink' })] }] },
        stats: [{ label: 'Preço / topo da banda', value: last(ratio(p, hi))?.v ?? null, format: 'multiple' }],
      };
    },
  },
  {
    slug: 'cowen-corridor',
    title: 'Corredor da média de 20 semanas',
    category: CAT,
    subcategory: MA,
    assets: 'btc',
    description:
      'O preço dividido pela média de 20 semanas, com o risco desta distância (topos de ciclo cada vez mais baixos, fundo no percentil 2). Em cima, o preço pintado por esse risco.',
    async compute(ctx) {
      const p = await ctx.price('btc');
      const r = ratio(p, sma(p, 140));
      const risk = computeRisk(r, { scale: 'log', lower: { from: 'quantile', q: 0.02 }, upper: { from: 'tops', fit: 'exponential' } });
      return {
        chart: {
          kind: 'time',
          xType: 'date',
          panes: [
            { height: 3, yScale: 'log', format: 'usd', series: [riskColoredPrice('Preço', p, risk.risk)] },
            { height: 2, yScale: 'log', format: 'multiple', series: [line('Preço / SMA 20s', r, { color: 's1' }), line('Limite superior', risk.upper, { color: 's8', dash: true }), line('Limite inferior', risk.lower, { color: 's1', dash: true })], hlines: [{ y: 1 }] },
          ],
        },
        stats: [
          { label: 'Preço / SMA 20s', value: last(r)?.v ?? null, format: 'multiple' },
          { label: 'Risco', value: last(risk.risk)?.v ?? null, format: 'risk' },
        ],
      };
    },
  },
  {
    slug: 'short-term-bubble-risk',
    title: 'Risco de bolha de curto prazo',
    category: CAT,
    subcategory: MA,
    assets: 'crypto-tradfi',
    description: 'Distância do preço à média de 20 semanas. Valores muito acima de 1 indicam uma subida rápida, que historicamente tende a corrigir.',
    async compute(ctx) {
      const p = await ctx.price(ctx.asset);
      const r = ratio(p, sma(p, 140));
      return {
        chart: { kind: 'time', xType: 'date', panes: [{ height: 1, yScale: 'log', format: 'multiple', series: [line('Preço / SMA 20s', r, { color: 's1' })], hlines: [{ y: 1 }] }] },
        stats: [{ label: 'Hoje', value: last(r)?.v ?? null, format: 'multiple' }],
      };
    },
  },
  {
    slug: 'pi-cycle-bottom-top',
    title: 'Pi Cycle (topo e fundo)',
    category: CAT,
    subcategory: MA,
    assets: 'btc',
    description:
      'Topo: quando a SMA de 111 dias cruza acima do dobro da SMA de 350 dias. Fundo: quando a EMA de 150 dias cruza abaixo da SMA de 471 dias × 0,745. Os cruzamentos estão marcados.',
    async compute(ctx) {
      const p = await ctx.price('btc');
      const a = sma(p, 111);
      const b = { t: p.t, v: sma(p, 350).v.map((x) => 2 * x) };
      const c = ema(p, 150);
      const d = { t: p.t, v: sma(p, 471).v.map((x) => 0.745 * x) };
      const tops = crossings(p.t, a.v, b.v).filter((x) => x.dir === 1);
      const bottoms = crossings(p.t, c.v, d.v).filter((x) => x.dir === -1);
      return {
        chart: {
          kind: 'time',
          xType: 'date',
          panes: [
            {
              height: 1,
              yScale: 'log',
              format: 'usd',
              series: [line('Preço', p, { color: 'ink' }), line('SMA 111', a, { color: 's2' }), line('2 × SMA 350', b, { color: 's8' }), line('EMA 150', c, { color: 's3', hidden: true }), line('0,745 × SMA 471', d, { color: 's1', hidden: true })],
              markers: [...tops.map((x) => ({ x: x.t, label: 'Topo', tone: 'down' as const })), ...bottoms.map((x) => ({ x: x.t, label: 'Fundo', tone: 'up' as const }))],
            },
          ],
        },
        stats: [{ label: 'SMA 111 / 2×SMA 350', value: last(ratio(a, b))?.v ?? null, format: 'multiple' }],
      };
    },
  },
  {
    slug: 'golden-death-crosses',
    title: 'Golden e death crosses',
    category: CAT,
    subcategory: MA,
    assets: 'crypto-tradfi',
    description: 'Cruzamentos da SMA de 50 dias com a SMA de 200 dias. Golden cross quando a de 50 sobe acima da de 200; death cross quando desce abaixo.',
    async compute(ctx) {
      const p = await ctx.price(ctx.asset);
      const a = sma(p, 50);
      const b = sma(p, 200);
      const x = crossings(p.t, a.v, b.v);
      return {
        chart: {
          kind: 'time',
          xType: 'date',
          panes: [
            {
              height: 1,
              yScale: 'log',
              format: 'usd',
              series: [line('Preço', p, { color: 'ink' }), line('SMA 50', a, { color: 's1' }), line('SMA 200', b, { color: 's2' })],
              markers: x.map((c) => ({ x: c.t, label: c.dir === 1 ? 'Golden' : 'Death', tone: c.dir === 1 ? ('up' as const) : ('down' as const) })),
            },
          ],
        },
      };
    },
  },
  {
    slug: 'relative-strength-index',
    title: 'RSI (índice de força relativa)',
    category: CAT,
    subcategory: TA,
    assets: 'crypto-tradfi',
    description: 'RSI de 14 dias (Wilder). Acima de 70 é tradicionalmente lido como sobrecomprado; abaixo de 30, sobrevendido.',
    async compute(ctx) {
      const p = await ctx.price(ctx.asset);
      const r = rsi(p, 14);
      return {
        chart: {
          kind: 'time',
          xType: 'date',
          panes: [
            { height: 3, yScale: 'log', format: 'usd', series: [line('Preço', p, { color: 'ink' })] },
            { height: 2, yScale: 'linear', format: 'num', yDomain: [0, 100], series: [line('RSI 14', r, { color: 's1' })], hlines: [{ y: 70 }, { y: 30 }] },
          ],
        },
        stats: [{ label: 'RSI 14', value: last(r)?.v ?? null, format: 'num' }],
      };
    },
  },
  {
    slug: 'moving-average-convergence-divergence',
    title: 'MACD',
    category: CAT,
    subcategory: TA,
    assets: 'crypto-tradfi',
    description: 'MACD (EMA 12 − EMA 26) com a linha de sinal (EMA 9 do MACD) e o histograma da diferença, calculado sobre o preço semanal.',
    async compute(ctx) {
      const p = await ctx.price(ctx.asset);
      // Weekly closes (Sundays, UTC) — the daily MACD is too noisy to read over years.
      const wk = { t: [] as number[], v: [] as number[] };
      p.t.forEach((d, i) => {
        if ((d + 4) % 7 === 0) {
          wk.t.push(d);
          wk.v.push(p.v[i]);
        }
      });
      const m = macd(wk);
      return {
        chart: {
          kind: 'time',
          xType: 'date',
          panes: [
            { height: 3, yScale: 'log', format: 'usd', series: [line('Preço', p, { color: 'ink' })] },
            { height: 2, yScale: 'linear', format: 'compact', series: [bars('Histograma', m.hist), line('MACD', m.line, { color: 's1' }), line('Sinal', m.signal, { color: 's2' })], hlines: [{ y: 0 }] },
          ],
        },
      };
    },
  },
  {
    slug: 'bollinger-bands',
    title: 'Bandas de Bollinger',
    category: CAT,
    subcategory: TA,
    assets: 'crypto-tradfi',
    description: 'Média de 20 dias ± 2 desvios-padrão. Em baixo, a largura da banda: valores baixos indicam pouca volatilidade, que costuma anteceder movimentos grandes.',
    async compute(ctx) {
      const p = await ctx.price(ctx.asset);
      const b = bollinger(p, 20, 2);
      const width = zip(zip(b.upper, b.lower, (u, l) => u - l), b.mid, (w, m) => (w / m) * 100);
      return {
        chart: {
          kind: 'time',
          xType: 'date',
          panes: [
            { height: 3, yScale: 'log', format: 'usd', series: [band('Bandas ±2σ', b.lower, b.upper, 's1'), line('SMA 20', b.mid, { color: 's1', dash: true }), line('Preço', p, { color: 'ink' })] },
            { height: 1, yScale: 'log', format: 'pct', series: [line('Largura da banda', width, { color: 's2' })] },
          ],
        },
        stats: [{ label: 'Largura', value: last(width)?.v ?? null, format: 'pct' }],
      };
    },
  },
];
