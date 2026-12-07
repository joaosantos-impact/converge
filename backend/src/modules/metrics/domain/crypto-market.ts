/**
 * Whole-market crypto aggregates from Coin Metrics Community data: total
 * market cap (an approximation: only the assets Coin Metrics covers for free)
 * and daily advances and declines across the coins we price.
 */
import { CM_MCAP_ASSETS } from '../../market-data/domain/assets';
import { assetsFor } from './asset-scope';
import type { MetricContext } from './definitions/types';
import type { TS } from './math/time-series';

/** Wrapped or bridged copies of other coins: counting them would count the same value twice. */
const WRAPPED = new Set(['wbtc', 'weth', 'renbtc', 'hbtc']);

/**
 * One market-cap series per coin. Coin Metrics also lists per-chain copies
 * ("usdt_eth", "usdt_trx"); when the coin itself is listed those are parts of
 * it and are skipped, otherwise the chain parts are summed ("leo_eos" + "leo_eth").
 */
export function marketCapGroups(ids: string[] = CM_MCAP_ASSETS): Map<string, string[]> {
  const bases = new Set(ids.filter((a) => !a.includes('_')));
  const groups = new Map<string, string[]>();
  for (const id of ids) {
    const base = id.split('_')[0];
    if (WRAPPED.has(base) || (id.includes('_') && bases.has(base))) continue;
    groups.set(base, [...(groups.get(base) ?? []), id]);
  }
  return groups;
}

/** Day → value maps summed into one series (days where any part has data). */
function sumByDay(parts: TS[]): TS {
  const total = new Map<number, number>();
  for (const s of parts) s.t.forEach((d, i) => Number.isFinite(s.v[i]) && total.set(d, (total.get(d) ?? 0) + s.v[i]));
  const t = [...total.keys()].sort((a, b) => a - b);
  return { t, v: t.map((d) => total.get(d) as number) };
}

/** Days a market cap may lag its price before it is carried forward. */
const STALE_CAP_DAYS = 7;

/**
 * Coin Metrics stopped publishing the free market cap of several coins years
 * ago (BNB in 2019, DOT in 2022) while it still publishes their price. Past the
 * last published cap, carry it forward with the price at the supply implied on
 * that day (cap ÷ price): otherwise the coin keeps a years-old cap, or drops out
 * of the totals altogether.
 */
export function extendCapWithPrice(cap: TS, price: TS): TS {
  const lastDay = cap.t[cap.t.length - 1];
  if (lastDay === undefined || price.t.length === 0 || price.t[price.t.length - 1] - lastDay <= STALE_CAP_DAYS) return cap;
  const p0 = price.v[price.t.indexOf(lastDay)];
  const supply = cap.v[cap.v.length - 1] / p0;
  if (!Number.isFinite(supply) || supply <= 0) return cap;
  const t = [...cap.t];
  const v = [...cap.v];
  price.t.forEach((d, i) => {
    if (d > lastDay && Number.isFinite(price.v[i])) {
      t.push(d);
      v.push(price.v[i] * supply);
    }
  });
  return { t, v };
}

/** Market cap of each coin (chain parts summed), keyed by coin. */
export async function coinMarketCaps(ctx: MetricContext): Promise<Map<string, TS>> {
  const out = new Map<string, TS>();
  for (const [coin, ids] of marketCapGroups()) {
    const parts = await Promise.all(ids.map((id) => ctx.series(`cm.${id}.CapMrktCurUSD`)));
    const cap = parts.length === 1 ? parts[0] : sumByDay(parts);
    out.set(coin, extendCapWithPrice(cap, await ctx.series(`cm.${coin}.PriceUSD`)));
  }
  return out;
}

/** Total market cap without the excluded coins (TOTAL, TOTAL2 = without BTC, TOTAL3 = without BTC and ETH). */
export function totalCap(caps: Map<string, TS>, exclude: string[] = []): TS {
  return sumByDay([...caps].filter(([coin]) => !exclude.includes(coin)).map(([, s]) => s));
}

export interface DailyBreadth {
  t: number[];
  advances: number[];
  declines: number[];
}

/** For each day, how many coins closed up and how many down (days with at least `minCoins` coins). */
export async function dailyBreadth(ctx: MetricContext, minCoins = 10): Promise<DailyBreadth> {
  const up = new Map<number, number>();
  const down = new Map<number, number>();
  for (const a of assetsFor('crypto')) {
    const p = await ctx.price(a);
    for (let i = 1; i < p.t.length; i++) {
      const r = p.v[i] / p.v[i - 1] - 1;
      if (!Number.isFinite(r) || p.t[i] - p.t[i - 1] > 3) continue;
      const m = r > 0 ? up : r < 0 ? down : null;
      m?.set(p.t[i], (m.get(p.t[i]) ?? 0) + 1);
    }
  }
  const t = [...new Set([...up.keys(), ...down.keys()])].filter((d) => (up.get(d) ?? 0) + (down.get(d) ?? 0) >= minCoins).sort((a, b) => a - b);
  return { t, advances: t.map((d) => up.get(d) ?? 0), declines: t.map((d) => down.get(d) ?? 0) };
}
