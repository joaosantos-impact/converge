/**
 * Company fundamentals (SEC EDGAR, split-adjusted at ingest) turned into
 * daily valuation series. Each quarterly value counts from the end of the
 * period it describes, not from the filing date (weeks later).
 */
import type { FundamentalField } from '../../market-data/domain/companies';
import type { MetricContext } from './definitions/types';
import { asOf, clean, map, resampleAsOf, TS, zip } from './math/time-series';

export const fundamental = (ctx: MetricContext, field: FundamentalField): Promise<TS> => ctx.series(`edgar.${ctx.asset}.${field}`);

/** A quarterly series carried onto the days of a daily one (days before its first value are dropped). */
export function onDaysOf(quarterly: TS, daily: TS): TS {
  return clean(resampleAsOf(quarterly, daily.t));
}

/** a / b on the days both have; a non-positive denominator gives no value when `positiveOnly`. */
export function ratio(a: TS, b: TS, positiveOnly = false): TS {
  return clean(zip(a, b, (x, y) => (y === 0 || (positiveOnly && y <= 0) ? NaN : x / y)));
}

/** Daily price over a quarterly value (P/E, P/B, P/S): carries the quarterly value onto the price days. */
export function priceOver(price: TS, quarterly: TS): TS {
  return ratio(price, onDaysOf(quarterly, price), true);
}

export function marketCap(price: TS, shares: TS): TS {
  return clean(zip(price, onDaysOf(shares, price), (p, s) => p * s));
}

/** Average of each value and the one about a year earlier (for returns on equity and assets). */
export function yearAverage(quarterly: TS): TS {
  return clean(map(quarterly, (v, _i, t) => (Number.isFinite(asOf(quarterly, t - 350)) && t - quarterly.t[0] >= 350 ? (v + asOf(quarterly, t - 350)) / 2 : NaN)));
}

export const toPct = (s: TS): TS => map(s, (v) => v * 100);
