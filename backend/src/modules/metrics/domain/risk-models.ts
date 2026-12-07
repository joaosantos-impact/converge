import { isoToDay } from '../../market-data/domain/days';
import { computeRisk, positionBetween, quantileRegressionRisk, RiskConfig, RiskResult } from './math/risk';
import { logLogFit } from './math/regression';
import { CM_MCAP_ASSETS } from '../../market-data/domain/assets';
import { extendCapWithPrice } from './crypto-market';
import { cumsum, map, sma, TS, zip, lagDays, align, mean, lowerBound } from './math/time-series';
import type { MetricContext } from './definitions/types';
import { attentionRisk, fearGreedRisk } from './social-risk';

/** Our BTC price risk: power-law bands through cycle bottoms and cycle tops (PLANO §4.2). */
export const BTC_PRICE_RISK: RiskConfig = {
  scale: 'log',
  lower: { from: 'bottoms', fit: 'powerLaw' },
  upper: { from: 'tops', fit: 'powerLaw' },
};

/** Price risk for any asset: BTC uses the cycle model, others the quantile power law. */
export async function priceRisk(ctx: MetricContext, asset: string): Promise<{ price: TS; r: RiskResult } | null> {
  const price = await ctx.price(asset);
  if (price.t.length === 0) return null;
  const r = asset === 'btc' ? computeRisk(price, BTC_PRICE_RISK) : quantileRegressionRisk(price);
  return r ? { price, r } : null;
}

/** Realised cap = market cap / MVRV (Coin Metrics community has both). */
export async function realisedCap(ctx: MetricContext, asset: string): Promise<{ mcap: TS; rcap: TS; mvrv: TS }> {
  const mcap = await ctx.series(`cm.${asset}.CapMrktCurUSD`);
  const mvrv = await ctx.series(`cm.${asset}.CapMVRVCur`);
  return { mcap, mvrv, rcap: zip(mcap, mvrv, (m, r) => (r > 0 ? m / r : NaN)) };
}

/** Thermocap = cumulative USD paid to miners (issuance + fees). */
export async function thermocap(ctx: MetricContext): Promise<TS> {
  const iss = await ctx.series('cm.btc.IssTotUSD');
  const feesNtv = await ctx.series('cm.btc.FeeTotNtv');
  const price = await ctx.price('btc');
  const feesUsd = zip(feesNtv, price, (f, p) => f * p);
  const rev = zip(iss, feesUsd, (a, b) => a + b);
  return cumsum(rev);
}

/** Risk = position between the 2.5% and 97.5% residual bands of a log-log regression vs days since genesis. */
export function regressionRisk(s: TS): TS {
  if (s.t.length < 2) return { t: [], v: [] };
  const fit = logLogFit(s);
  const lo = fit.at(0.025);
  const hi = fit.at(0.975);
  return { t: s.t, v: s.v.map((v, i) => positionBetween(v, lo.v[i], hi.v[i], 'log')) };
}

/** Stablecoins, wrapped and tokenised assets: not part of the "crypto market" for risk. */
const NOT_MARKET = /usd|dai|busd|pax|frax|sai|eurc|buidl|wbtc|weth|renbtc|hbtc|xaut|gusd/;

/**
 * Total crypto market cap, approximated as the sum of the Coin Metrics market
 * caps we ingest (stablecoins and wrapped tokens excluded; stale caps carried
 * forward with the price). Each coin counts
 * from its first day; a coin missing a recent day carries its last value for
 * up to 3 days, so late updates do not make the total dip.
 */
export async function totalCryptoMcap(ctx: MetricContext): Promise<TS> {
  const btc = await ctx.series('cm.btc.CapMrktCurUSD');
  if (btc.t.length === 0) return btc;
  const t = btc.t;
  const total = btc.v.slice();
  for (const a of CM_MCAP_ASSETS) {
    if (a === 'btc' || NOT_MARKET.test(a)) continue;
    // Caps Coin Metrics stopped publishing are carried forward with the price (see extendCapWithPrice).
    const s = extendCapWithPrice(await ctx.series(`cm.${a}.CapMrktCurUSD`), await ctx.series(`cm.${a.split('_')[0]}.PriceUSD`));
    if (s.t.length === 0) continue;
    for (let i = lowerBound(t, s.t[0]); i < t.length; i++) {
      const j = lowerBound(s.t, t[i] + 1) - 1;
      if (j >= 0 && t[i] - s.t[j] <= 3 && Number.isFinite(s.v[j])) total[i] += s.v[j];
    }
  }
  return { t, v: total };
}

export interface RiskIndicator {
  id: string;
  title: string;
  category: 'price' | 'onchain' | 'social';
  /** 0 = shown but not counted in the category average (as in ITC). */
  weight: 0 | 1;
  /** Short explanation of the bands. */
  method: string;
  compute(ctx: MetricContext): Promise<TS>;
}

const TOPS_EXP = { from: 'tops', fit: 'exponential' } as const;

export const RISK_INDICATORS: RiskIndicator[] = [
  {
    id: 'btc-risk',
    title: 'Risco do preço (BTC)',
    category: 'price',
    weight: 1,
    method: 'Preço entre a lei de potência dos fundos e a dos topos de ciclo',
    async compute(ctx) {
      return (await priceRisk(ctx, 'btc'))?.r.risk ?? { t: [], v: [] };
    },
  },
  {
    id: 'btc-regression',
    title: 'Regressão logarítmica (BTC)',
    category: 'price',
    weight: 1,
    method: 'Preço entre os percentis 2,5 e 97,5 dos desvios à regressão log-log vs dias desde o génese',
    async compute(ctx) {
      return regressionRisk(await ctx.price('btc'));
    },
  },
  {
    id: 'mcap-risk',
    title: 'Risco da capitalização total',
    category: 'price',
    weight: 1,
    method: 'Capitalização total (soma das moedas seguidas, sem stablecoins) entre as leis de potência dos fundos e dos topos de ciclo',
    async compute(ctx) {
      const m = await totalCryptoMcap(ctx);
      return m.t.length ? computeRisk(m, BTC_PRICE_RISK).risk : m;
    },
  },
  {
    id: 'mcap-regression',
    title: 'Regressão logarítmica (capitalização total)',
    category: 'price',
    weight: 1,
    method: 'Capitalização total entre os percentis 2,5 e 97,5 dos desvios à regressão log-log',
    async compute(ctx) {
      return regressionRisk(await totalCryptoMcap(ctx));
    },
  },
  {
    id: 'cowen-corridor',
    title: 'Distância à média de 20 semanas',
    category: 'price',
    weight: 1,
    method: 'Preço / SMA 140 dias; banda superior pelos topos (decrescentes), inferior no percentil 2',
    async compute(ctx) {
      const p = await ctx.price('btc');
      const ratio = zip(p, sma(p, 140), (a, b) => a / b);
      return computeRisk(ratio, { scale: 'log', lower: { from: 'quantile', q: 0.02 }, upper: TOPS_EXP }).risk;
    },
  },
  {
    id: 'sma-200w',
    title: 'Múltiplo da média de 200 semanas',
    category: 'price',
    weight: 1,
    method: 'Preço / SMA 1400 dias; topos decrescentes, inferior no percentil 1',
    async compute(ctx) {
      const p = await ctx.price('btc');
      const ratio = zip(p, sma(p, 1400), (a, b) => a / b);
      return computeRisk(ratio, { scale: 'log', lower: { from: 'quantile', q: 0.01 }, upper: TOPS_EXP }).risk;
    },
  },
  {
    id: 'pi-cycle',
    title: 'Pi Cycle (SMA 111 / 2×SMA 350)',
    category: 'price',
    weight: 1,
    method: 'Rácio entre as duas médias; 1 quando se cruzam (sinal histórico de topo)',
    async compute(ctx) {
      const p = await ctx.price('btc');
      const ratio = zip(sma(p, 111), sma(p, 350), (a, b) => a / (2 * b));
      return computeRisk(ratio, { scale: 'log', lower: { from: 'quantile', q: 0.02 }, upper: { from: 'value', value: 1 } }).risk;
    },
  },
  {
    id: 'running-roi',
    title: 'ROI a 1 ano',
    category: 'price',
    weight: 0,
    method: 'Preço / preço há 365 dias; topos decrescentes',
    async compute(ctx) {
      const p = await ctx.price('btc');
      const roi = zip(p, lagDays(p, 365), (a, b) => a / b);
      return computeRisk(roi, { scale: 'log', lower: { from: 'quantile', q: 0.02 }, upper: TOPS_EXP }).risk;
    },
  },
  {
    id: 'mvrv',
    title: 'MVRV',
    category: 'onchain',
    weight: 1,
    method: 'Market cap / realised cap; fundos constantes, topos decrescentes',
    async compute(ctx) {
      const mvrv = await ctx.series('cm.btc.CapMVRVCur');
      return computeRisk(mvrv, { scale: 'log', lower: { from: 'bottoms', fit: 'constant' }, upper: TOPS_EXP }).risk;
    },
  },
  {
    id: 'mvrv-z',
    title: 'MVRV Z-Score',
    category: 'onchain',
    weight: 1,
    method: 'Fundos constantes, topos decrescentes (reta pelos topos de ciclo)',
    async compute(ctx) {
      const z = await mvrvZ(ctx);
      return computeRisk(z, { scale: 'linear', lower: { from: 'bottoms', fit: 'constant' }, upper: { from: 'tops', fit: 'linear' } }).risk;
    },
  },
  {
    id: 'puell',
    title: 'Puell Multiple',
    category: 'onchain',
    weight: 1,
    method: 'SMA 7 dias; fundos constantes, topos decrescentes',
    async compute(ctx) {
      const p = sma(await puell(ctx), 7);
      return computeRisk(p, { scale: 'log', lower: { from: 'bottoms', fit: 'constant' }, upper: TOPS_EXP }).risk;
    },
  },
  {
    id: 'fees',
    title: 'Comissões de transação',
    category: 'onchain',
    weight: 0,
    method: 'SMA 7 dias em USD; 1 no máximo de 2017. Não conta: desde 2023 as comissões já não acompanham os ciclos',
    async compute(ctx) {
      const fees = sma(await feesUsd(ctx), 7);
      let ath2017 = 0;
      const a = isoToDay('2017-12-01');
      const b = isoToDay('2018-01-31');
      fees.t.forEach((d, i) => {
        if (d >= a && d <= b && fees.v[i] > ath2017) ath2017 = fees.v[i];
      });
      return computeRisk(fees, { scale: 'log', lower: { from: 'bottoms', fit: 'constant' }, upper: { from: 'value', value: ath2017 } }).risk;
    },
  },
  {
    id: 'mctc',
    title: 'Market cap / thermocap',
    category: 'onchain',
    weight: 1,
    method: 'Fundos constantes, topos decrescentes',
    async compute(ctx) {
      const r = await mctc(ctx);
      return computeRisk(r, { scale: 'log', lower: { from: 'bottoms', fit: 'constant' }, upper: TOPS_EXP }).risk;
    },
  },
  {
    id: 'nupl',
    title: 'NUPL',
    category: 'onchain',
    weight: 0,
    method: 'Entre o mínimo e o máximo históricos (é uma transformação do MVRV, por isso não conta)',
    async compute(ctx) {
      const mvrv = await ctx.series('cm.btc.CapMVRVCur');
      const n = map(mvrv, (x) => 1 - 1 / x);
      return computeRisk(n, { scale: 'linear', lower: { from: 'quantile', q: 0 }, upper: { from: 'quantile', q: 1 } }).risk;
    },
  },
  {
    id: 'fear-greed',
    title: 'Fear & Greed (SMA 90 dias)',
    category: 'social',
    weight: 1,
    method: 'Entre o mínimo e o máximo históricos da média de 90 dias',
    compute: fearGreedRisk,
  },
  {
    id: 'wikipedia',
    title: 'Visitas à Wikipedia (Bitcoin)',
    category: 'social',
    weight: 0,
    method: 'EMA 14 dias face à média de 365 dias, entre os percentis 1 e 99',
    async compute(ctx) {
      return attentionRisk(await ctx.series('wiki.bitcoin'));
    },
  },
];

/** Minimum weighted indicators with a value for a category to publish (ITC uses 6 for price, 4 for social). */
export const CATEGORY_MIN: Record<RiskIndicator['category'], number> = { price: 3, onchain: 3, social: 1 };

export async function mvrvZ(ctx: MetricContext): Promise<TS> {
  const { mcap, rcap } = await realisedCap(ctx, 'btc');
  const j = align(mcap, rcap);
  // Standard deviation of market cap over all history *up to each day* (no look-ahead).
  let n = 0, m = 0, m2 = 0;
  const v = j.a.map((x, i) => {
    n++;
    const d = x - m;
    m += d / n;
    m2 += d * (x - m);
    const sd = n > 30 ? Math.sqrt(m2 / (n - 1)) : NaN;
    return (x - j.b[i]) / sd;
  });
  return { t: j.t, v };
}

export async function puell(ctx: MetricContext): Promise<TS> {
  const iss = await ctx.series('cm.btc.IssTotUSD');
  return zip(iss, sma(iss, 365), (a, b) => a / b);
}

export async function feesUsd(ctx: MetricContext, asset = 'btc'): Promise<TS> {
  const f = await ctx.series(`cm.${asset}.FeeTotNtv`);
  return zip(f, await ctx.price(asset), (a, b) => a * b);
}

export async function mctc(ctx: MetricContext): Promise<TS> {
  const mcap = await ctx.series('cm.btc.CapMrktCurUSD');
  return zip(mcap, await thermocap(ctx), (a, b) => a / b);
}

type RiskCategory = RiskIndicator['category'];
const RISK_CATEGORIES: RiskCategory[] = ['price', 'onchain', 'social'];

/** Category and summary averages, day by day. */
export function aggregateRisk(items: { ind: RiskIndicator; risk: TS }[]): { categories: Record<RiskCategory, TS>; summary: TS } {
  const t = unionDays(items.map((it) => it.risk));
  const lookup = items.map((it) => ({ ind: it.ind, byDay: new Map(it.risk.t.map((d, i) => [d, it.risk.v[i]])) }));
  const categories = {} as Record<RiskCategory, TS>;
  for (const c of RISK_CATEGORIES) {
    const members = lookup.filter((l) => l.ind.category === c && l.ind.weight > 0).map((l) => l.byDay);
    categories[c] = { t, v: t.map((d) => categoryMean(members, d, CATEGORY_MIN[c])) };
  }
  return { categories, summary: { t, v: t.map((_, i) => summaryAt(categories, i)) } };
}

function unionDays(series: TS[]): number[] {
  const days = new Set<number>();
  for (const s of series) for (const d of s.t) days.add(d);
  return [...days].sort((a, b) => a - b);
}

/** Mean of the members that have a value on `day`, if at least `min` do. */
function categoryMean(members: Map<number, number>[], day: number, min: number): number {
  const values = members.map((m) => m.get(day)).filter((x): x is number => Number.isFinite(x));
  return values.length >= min ? mean(values) : NaN;
}

/** Price and on-chain are required; social is optional (it starts in 2018). */
function summaryAt(categories: Record<RiskCategory, TS>, i: number): number {
  const p = categories.price.v[i];
  const o = categories.onchain.v[i];
  if (!Number.isFinite(p) || !Number.isFinite(o)) return NaN;
  return mean([p, o, categories.social.v[i]]);
}
