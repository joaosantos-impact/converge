/**
 * S&P 500 series derived from Robert Shiller's monthly data (since 1871):
 * aligned monthly fields, total return, total-return CAPE and excess CAPE yield.
 */
import { asOf, TS } from './math/time-series';
import type { MetricContext } from './definitions/types';

/** Dividends and earnings are published with a lag; carry them at most this many days. */
const MAX_CARRY_DAYS = 200;
const CAPE_MONTHS = 120;

export interface ShillerMonthly {
  t: number[];
  price: number[];
  dividend: number[];
  earnings: number[];
  cpi: number[];
  gs10: number[];
}

/** Every Shiller field on the price's months (dividends/earnings carried briefly when late). */
export async function shillerMonthly(ctx: MetricContext): Promise<ShillerMonthly> {
  const price = await ctx.series('shiller.price');
  const field = async (id: string) => carriedOn(await ctx.series(`shiller.${id}`), price.t);
  return {
    t: price.t,
    price: price.v,
    dividend: await field('dividend'),
    earnings: await field('earnings'),
    cpi: await field('cpi'),
    gs10: await field('gs10'),
  };
}

function carriedOn(s: TS, days: number[]): number[] {
  const lastDay = s.t[s.t.length - 1] ?? -Infinity;
  return days.map((d) => (d - lastDay > MAX_CARRY_DAYS ? NaN : asOf(s, d)));
}

export const series = (m: ShillerMonthly, v: number[]): TS => ({ t: m.t, v });

/** Ratio of two fields, × `mul` (e.g. dividend yield = dividend / price × 100). */
export const ratio = (m: ShillerMonthly, a: number[], b: number[], mul = 1): TS => series(m, a.map((x, i) => (b[i] > 0 ? (x / b[i]) * mul : NaN)));

/** Value in today's dollars (deflated by Shiller's CPI, rebased on the latest CPI). */
export function real(m: ShillerMonthly, v: number[]): TS {
  const cpiNow = lastFinite(m.cpi);
  return series(m, v.map((x, i) => (m.cpi[i] > 0 ? (x * cpiNow) / m.cpi[i] : NaN)));
}

/** Price index with dividends reinvested monthly (starts at the first price). */
export function totalReturn(m: ShillerMonthly): TS {
  const out = [m.price[0]];
  for (let i = 1; i < m.t.length; i++) {
    const d = Number.isFinite(m.dividend[i]) ? m.dividend[i] / 12 : 0;
    out.push(out[i - 1] * ((m.price[i] + d) / m.price[i - 1]));
  }
  return series(m, out);
}

/**
 * Total-return CAPE (Shiller): real total-return price over the 10-year
 * average of real earnings scaled to the total-return index, which corrects
 * the CAPE for changes in the payout ratio.
 */
export function totalReturnCape(m: ShillerMonthly): TS {
  const realTr = real(m, totalReturn(m).v).v;
  const realPrice = real(m, m.price).v;
  const scaledEarnings = real(m, m.earnings).v.map((e, i) => (e * realTr[i]) / realPrice[i]);
  return series(m, realTr.map((p, i) => p / trailingMean(scaledEarnings, i, CAPE_MONTHS)));
}

/** Excess CAPE yield: earnings yield of the CAPE minus the real 10-year rate (nominal − past 10-year inflation). */
export function excessCapeYield(m: ShillerMonthly, cape: TS): TS {
  return series(m, m.t.map((d, i) => {
    const c = asOf(cape, d);
    const past = m.cpi[i - CAPE_MONTHS];
    if (!(c > 0) || !(past > 0)) return NaN;
    const inflation = ((m.cpi[i] / past) ** (1 / 10) - 1) * 100;
    return 100 / c - (m.gs10[i] - inflation);
  }));
}

function trailingMean(v: number[], i: number, n: number): number {
  if (i < n - 1) return NaN;
  let sum = 0;
  for (let k = i - n + 1; k <= i; k++) {
    if (!Number.isFinite(v[k])) return NaN;
    sum += v[k];
  }
  return sum / n;
}

function lastFinite(v: number[]): number {
  for (let i = v.length - 1; i >= 0; i--) if (Number.isFinite(v[i])) return v[i];
  return NaN;
}
