import { logLogFit } from '../math/regression';
import { last, TS } from '../math/time-series';
import { priceRisk } from '../risk-models';
import { CM_PRICE_ASSETS } from '../../../market-data/domain/assets';
import { band, line, STABLECOINS } from './helpers';
import { emptyBars, emptyTime, riskColoredOutput, riskHistoryOutput, timeInRiskBands } from './risk-charts';
import type { MetricDef } from './types';

const CAT = 'Preço';

export const priceRiskMetrics: MetricDef[] = [
  {
    slug: 'risk',
    title: 'Risco histórico',
    category: CAT,
    subcategory: 'Risco',
    assets: 'crypto',
    description:
      'Risco de 0 a 1 ao longo do tempo. Para o BTC, é a posição do preço (em escala logarítmica) entre uma lei de potência ajustada aos fundos de ciclo e outra ajustada aos topos. ' +
      'Para as outras moedas, as bandas são os percentis 3 e 97 dos desvios a uma regressão de lei de potência sobre o histórico da própria moeda. As bandas usam todo o histórico, por isso o risco passado é uma leitura em retrospetiva, não um sinal que estava disponível na altura.',
    async compute(ctx) {
      const pr = await priceRisk(ctx, ctx.asset);
      return pr ? riskHistoryOutput(pr.price, pr.r) : emptyTime();
    },
  },
  {
    slug: 'risk-colorcoded',
    title: 'Preço colorido pelo risco',
    category: CAT,
    subcategory: 'Risco',
    assets: 'crypto',
    description: 'O preço, com cada dia pintado pelo risco desse dia: azul quando o risco era baixo, vermelho quando era alto, cinzento a meio.',
    async compute(ctx) {
      const pr = await priceRisk(ctx, ctx.asset);
      return pr ? riskColoredOutput(pr.price, pr.r.risk) : emptyTime();
    },
  },
  {
    slug: 'risk-time',
    title: 'Tempo em cada banda de risco',
    category: CAT,
    subcategory: 'Risco',
    assets: 'crypto',
    description: 'Percentagem dos dias do histórico passada em cada banda de risco de 0,1.',
    async compute(ctx) {
      const pr = await priceRisk(ctx, ctx.asset);
      return pr ? { chart: timeInRiskBands(pr.r.risk) } : emptyBars();
    },
  },
  {
    slug: 'risk-levels',
    title: 'Risco atual de cada moeda',
    category: CAT,
    subcategory: 'Risco',
    assets: 'none',
    description: 'O risco de hoje para todas as moedas com pelo menos 2 anos de histórico, do mais baixo para o mais alto.',
    async compute(ctx) {
      const rows: { asset: string; risk: number }[] = [];
      for (const a of CM_PRICE_ASSETS) {
        if (STABLECOINS.has(a)) continue;
        const pr = await priceRisk(ctx, a);
        const l = pr && last(pr.r.risk);
        if (l && l.t >= (last(pr.price)?.t ?? 0) - 7) rows.push({ asset: a, risk: l.v });
      }
      rows.sort((x, y) => x.risk - y.risk);
      return {
        chart: {
          kind: 'bars',
          categories: rows.map((r) => r.asset.toUpperCase()),
          series: [{ label: 'Risco', values: rows.map((r) => r.risk) }],
          format: 'risk',
          colorBy: rows.map((r) => r.risk),
        },
      };
    },
  },
  {
    slug: 'logarithmic-regression',
    title: 'Regressão logarítmica',
    category: CAT,
    subcategory: 'Regressão logarítmica',
    assets: 'btc',
    description:
      'Regressão do log do preço contra o log dos dias desde o bloco génese (lei de potência). A linha central é o "valor justo" da regressão; as bandas estão nos percentis 2,5 e 97,5 dos desvios.',
    async compute(ctx) {
      const p = await ctx.price('btc');
      const fit = logLogFit(p);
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
                band('Banda 2,5–97,5%', fit.at(0.025), fit.at(0.975)),
                line('Valor justo', fit.mid, { color: 's1' }),
                line('Preço', p, { color: 'ink' }),
              ],
            },
          ],
        },
        stats: [
          { label: 'R²', value: fit.r2, format: 'num' },
          { label: 'Valor justo hoje', value: last(fit.mid)?.v ?? null, format: 'usd' },
        ],
      };
    },
  },
  {
    slug: 'fair-value-logarithmic-regression',
    title: 'Preço vs valor justo (regressão)',
    category: CAT,
    subcategory: 'Regressão logarítmica',
    assets: 'btc',
    description: 'O preço dividido pelo valor justo da regressão logarítmica. Acima de 1, o preço está acima da tendência de longo prazo.',
    async compute(ctx) {
      const p = await ctx.price('btc');
      const fit = logLogFit(p);
      const ratio: TS = { t: p.t, v: p.v.map((x, i) => x / fit.mid.v[i]) };
      return {
        chart: { kind: 'time', xType: 'date', panes: [{ height: 1, yScale: 'log', format: 'multiple', series: [line('Preço / valor justo', ratio, { color: 's1' })], hlines: [{ y: 1, label: 'Valor justo' }] }] },
        stats: [{ label: 'Hoje', value: last(ratio)?.v ?? null, format: 'multiple' }],
      };
    },
  },
  {
    slug: 'logarithmic-regression-rainbow',
    title: 'Arco-íris da regressão logarítmica',
    category: CAT,
    subcategory: 'Regressão logarítmica',
    assets: 'btc',
    description:
      'A regressão logarítmica com bandas nos percentis 5, 25, 50, 75 e 95 dos desvios. As cores vão do azul (zonas historicamente baratas) ao vermelho (zonas historicamente caras).',
    async compute(ctx) {
      const p = await ctx.price('btc');
      const fit = logLogFit(p);
      const qs = [0.01, 0.05, 0.25, 0.5, 0.75, 0.95, 0.99];
      const colors = ['s1', 's1', 's3', 'muted', 's4', 's8', 's8'] as const;
      const series = [];
      for (let i = 0; i < qs.length - 1; i++) {
        series.push({ ...band(`${qs[i] * 100}–${qs[i + 1] * 100}%`, fit.at(qs[i]), fit.at(qs[i + 1]), colors[i]) });
      }
      series.push(line('Preço', p, { color: 'ink' }));
      return { chart: { kind: 'time', xType: 'date', panes: [{ height: 1, yScale: 'log', format: 'usd', series }] } };
    },
  },
  {
    slug: 'asymmetric-quantile-regression-fan',
    title: 'Leque de regressão por quantis',
    category: CAT,
    subcategory: 'Regressão logarítmica',
    assets: 'crypto',
    description:
      'Regressão de lei de potência sobre o histórico do ativo, com o leque desenhado nos quantis 10, 25, 75 e 90 dos desvios. É assimétrico porque os desvios para cima são maiores do que para baixo.',
    async compute(ctx) {
      const p = await ctx.price(ctx.asset);
      if (p.t.length < 365) return { chart: { kind: 'time', xType: 'date', panes: [] }, notes: ['Histórico insuficiente.'] };
      const fit = logLogFit(p, ctx.asset === 'btc' ? undefined : p.t[0] - 30);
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
                band('10–90%', fit.at(0.1), fit.at(0.9), 'muted'),
                band('25–75%', fit.at(0.25), fit.at(0.75), 's1'),
                line('Mediana', fit.at(0.5), { color: 's1', dash: true }),
                line('Preço', p, { color: 'ink' }),
              ],
            },
          ],
        },
      };
    },
  },
];

export { logLogFit };
