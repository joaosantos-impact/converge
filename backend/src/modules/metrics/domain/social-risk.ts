/**
 * Social risk: how much attention a market gets compared with its own history.
 * Attention peaks near euphoric tops, so high attention reads as high risk.
 * Each source is put on a 0–1 scale on its own; the social risk is their mean.
 */
import type { MetricContext } from './definitions/types';
import { computeRisk } from './math/risk';
import { ema, mean, sma, TS, zip } from './math/time-series';

export type SocialMarket = 'crypto' | 'stocks' | 'metals';

interface WikiTopic {
  /** Stored series id (wiki.*, English Wikipedia page views). */
  series: string;
  title: string;
}

export const SOCIAL_TOPICS: Record<SocialMarket, WikiTopic[]> = {
  crypto: [
    { series: 'wiki.bitcoin', title: 'Wikipedia: Bitcoin' },
    { series: 'wiki.ethereum', title: 'Wikipedia: Ethereum' },
    { series: 'wiki.cryptocurrency', title: 'Wikipedia: criptomoeda' },
  ],
  stocks: [
    { series: 'wiki.stock-market', title: 'Wikipedia: mercado de ações' },
    { series: 'wiki.sp500', title: 'Wikipedia: S&P 500' },
    { series: 'wiki.day-trading', title: 'Wikipedia: day trading' },
  ],
  metals: [
    { series: 'wiki.gold-investment', title: 'Wikipedia: ouro como investimento' },
    { series: 'wiki.silver-investment', title: 'Wikipedia: prata como investimento' },
    { series: 'wiki.precious-metal', title: 'Wikipedia: metais preciosos' },
  ],
};

/**
 * Page views (14-day EMA) over their own average of the past year, between the 1st and
 * 99th percentiles of that ratio (log scale). Dividing by the past year removes the slow
 * decline of Wikipedia traffic, which would otherwise make every early year look "hot".
 */
export function attentionRisk(views: TS): TS {
  const ratio = zip(ema(views, 14), sma(views, 365), (a, b) => (b > 0 ? a / b : NaN));
  return computeRisk(ratio, { scale: 'log', lower: { from: 'quantile', q: 0.01 }, upper: { from: 'quantile', q: 0.99 } }).risk;
}

/** Crypto Fear & Greed, 90-day average, between its historical minimum and maximum. */
export async function fearGreedRisk(ctx: MetricContext): Promise<TS> {
  const f = sma(await ctx.series('alt.fng'), 90);
  return computeRisk(f, { scale: 'linear', lower: { from: 'quantile', q: 0 }, upper: { from: 'quantile', q: 1 } }).risk;
}

export interface SocialRisk {
  parts: { title: string; risk: TS }[];
  risk: TS;
}

export async function socialRisk(ctx: MetricContext, market: SocialMarket): Promise<SocialRisk> {
  const parts = await Promise.all(SOCIAL_TOPICS[market].map(async (t) => ({ title: t.title, risk: attentionRisk(await ctx.series(t.series)) })));
  if (market === 'crypto') parts.push({ title: 'Fear & Greed (média de 90 dias)', risk: await fearGreedRisk(ctx) });
  return { parts, risk: averageRisk(parts.map((p) => p.risk), 2) };
}

/** Mean of the parts that have a value on each day; days with fewer than `min` parts are left out. */
export function averageRisk(parts: TS[], min: number): TS {
  const days = [...new Set(parts.flatMap((p) => p.t))].sort((a, b) => a - b);
  const byDay = parts.map((p) => new Map(p.t.map((d, i) => [d, p.v[i]])));
  const t: number[] = [];
  const v: number[] = [];
  for (const d of days) {
    const xs = byDay.map((m) => m.get(d)).filter((x): x is number => x !== undefined && Number.isFinite(x));
    if (xs.length < min) continue;
    t.push(d);
    v.push(mean(xs));
  }
  return { t, v };
}
