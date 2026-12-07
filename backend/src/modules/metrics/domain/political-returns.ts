/**
 * S&P 500 calendar-year total returns grouped by political regime.
 */
import { calendarYearReturns, monthOfDay, yearOfDay } from './math/calendar';
import { mean, quantile } from './math/time-series';
import { RegimeGroup, regimeGroups, regimeOfYear } from './politics';
import { shillerMonthly, totalReturn } from './sp500';
import type { MetricContext } from './definitions/types';

export interface YearReturn {
  year: number;
  /** Total return in %, December to December. */
  ret: number;
  /** 10-year Treasury rate at the start of the year, in %. */
  rate: number;
}

/** Complete calendar years of S&P 500 total return since 1872 (Shiller). */
export async function annualTotalReturns(ctx: MetricContext): Promise<YearReturn[]> {
  const m = await shillerMonthly(ctx);
  const tr = totalReturn(m);
  const lastDay = m.t[m.t.length - 1];
  const partialYear = monthOfDay(lastDay) === 11 ? Infinity : yearOfDay(lastDay);
  const rateByYear = new Map<number, number>();
  m.t.forEach((d, i) => {
    if (monthOfDay(d) === 0) rateByYear.set(yearOfDay(d), m.gs10[i]);
  });
  return [...calendarYearReturns(tr)]
    .filter(([year]) => year < partialYear)
    .map(([year, ret]) => ({ year, ret, rate: rateByYear.get(year) ?? NaN }));
}

/** Returns of the years whose regime belongs to `group`. */
export function yearsIn(years: YearReturn[], group: RegimeGroup): YearReturn[] {
  return years.filter((y) => {
    const r = regimeOfYear(y.year);
    return r !== null && regimeGroups(r).includes(group);
  });
}

export interface ReturnStats {
  n: number;
  mean: number;
  median: number;
  std: number;
  positive: number;
  worst: number;
  best: number;
  /** Mean excess return over the 10-year rate, divided by its standard deviation. */
  sharpe: number;
}

export function returnStats(years: YearReturn[]): ReturnStats {
  const r = years.map((y) => y.ret);
  const excess = years.map((y) => y.ret - y.rate).filter(Number.isFinite);
  return {
    n: r.length,
    mean: mean(r),
    median: quantile(r, 0.5),
    std: std(r),
    positive: r.length ? (r.filter((x) => x > 0).length / r.length) * 100 : NaN,
    worst: Math.min(...r),
    best: Math.max(...r),
    sharpe: mean(excess) / std(excess),
  };
}

function std(values: number[]): number {
  const m = mean(values);
  const a = values.filter(Number.isFinite);
  return a.length > 1 ? Math.sqrt(a.reduce((s, x) => s + (x - m) ** 2, 0) / (a.length - 1)) : NaN;
}
