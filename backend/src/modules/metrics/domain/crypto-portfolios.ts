/**
 * Hypothetical crypto index portfolios: the top coins by market cap,
 * rebalanced at the start of every month, weighted by market cap or equally.
 */
import { dayOf, monthOfDay, yearOfDay } from './math/calendar';
import { asOf, TS } from './math/time-series';

export interface CoinData {
  coin: string;
  price: TS;
  cap: TS;
}

export type Weighting = 'cap' | 'equal';

/** Weights of the `n` largest coins on `day` (coins with a price and a cap that day). */
export function topWeights(coins: CoinData[], day: number, n: number, weighting: Weighting): Map<CoinData, number> {
  const live = coins
    .map((c) => ({ c, cap: asOf(c.cap, day), price: asOf(c.price, day) }))
    .filter((x) => x.cap > 0 && x.price > 0 && day - (x.c.cap.t[0] ?? Infinity) >= 0)
    .sort((a, b) => b.cap - a.cap)
    .slice(0, n);
  const total = live.reduce((s, x) => s + (weighting === 'cap' ? x.cap : 1), 0);
  return new Map(live.map((x) => [x.c, (weighting === 'cap' ? x.cap : 1) / total]));
}

const nextMonth = (day: number) => dayOf(yearOfDay(day), monthOfDay(day) + 1);

/** Value of 1 invested on the first grid day, rebalanced monthly, on every day of `grid`. */
export function indexPortfolio(coins: CoinData[], grid: number[], n: number, weighting: Weighting): TS {
  const v: number[] = [];
  let base = 1;
  let start = grid[0];
  let weights = topWeights(coins, start, n, weighting);
  for (const day of grid) {
    if (day >= nextMonth(start)) {
      base = valueOn(weights, start, day, base);
      start = day;
      weights = topWeights(coins, start, n, weighting);
    }
    v.push(valueOn(weights, start, day, base));
  }
  return { t: grid, v };
}

function valueOn(weights: Map<CoinData, number>, start: number, day: number, base: number): number {
  let sum = 0;
  for (const [c, w] of weights) sum += w * (asOf(c.price, day) / asOf(c.price, start));
  return base * sum;
}
