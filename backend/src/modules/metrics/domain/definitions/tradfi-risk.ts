import { logLinearRisk, RiskResult } from '../math/risk';
import type { TS } from '../math/time-series';
import { emptyBars, emptyTime, riskColoredOutput, riskHistoryOutput, timeInRiskBands } from './risk-charts';
import type { MetricContext, MetricDef } from './types';

const CAT = 'Preço';
const SUB = 'Risco (TradFi)';
const METHOD =
  'As bandas são os percentis 3 e 97 dos desvios a uma regressão log-linear (crescimento composto constante) sobre todo o histórico do ativo. ' +
  'Como usam todo o histórico, o risco passado é uma leitura em retrospetiva.';

/** Price risk of a stock, index or commodity (PLANO §4.2: log-linear bands). */
export async function tradfiRisk(ctx: MetricContext, asset: string): Promise<{ price: TS; r: RiskResult } | null> {
  const price = await ctx.price(asset);
  const r = logLinearRisk(price);
  return r ? { price, r } : null;
}

export const tradfiRiskMetrics: MetricDef[] = [
  {
    slug: 'risk-tradfi',
    title: 'Risco histórico (TradFi)',
    category: CAT,
    subcategory: SUB,
    assets: 'tradfi',
    description: `Risco de 0 a 1 de índices, ações e matérias-primas. ${METHOD}`,
    async compute(ctx) {
      const pr = await tradfiRisk(ctx, ctx.asset);
      return pr ? riskHistoryOutput(pr.price, pr.r) : emptyTime();
    },
  },
  {
    slug: 'risk-colorcoded-tradfi',
    title: 'Preço colorido pelo risco (TradFi)',
    category: CAT,
    subcategory: SUB,
    assets: 'tradfi',
    description: `O preço, com cada dia pintado pelo risco desse dia: azul quando era baixo, vermelho quando era alto. ${METHOD}`,
    async compute(ctx) {
      const pr = await tradfiRisk(ctx, ctx.asset);
      return pr ? riskColoredOutput(pr.price, pr.r.risk) : emptyTime();
    },
  },
  {
    slug: 'risk-time-tradfi',
    title: 'Tempo em cada banda de risco (TradFi)',
    category: CAT,
    subcategory: SUB,
    assets: 'tradfi',
    description: 'Percentagem dos dias do histórico passada em cada banda de risco de 0,1.',
    async compute(ctx) {
      const pr = await tradfiRisk(ctx, ctx.asset);
      return pr ? { chart: timeInRiskBands(pr.r.risk) } : emptyBars();
    },
  },
];
