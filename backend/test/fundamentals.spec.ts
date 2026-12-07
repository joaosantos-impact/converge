import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { isoToDay } from '../src/modules/market-data/domain/days';
import { adjustForSplits, CompanyFacts, Fact, instantPoints, quarterValues, readFacts, ttmPoints, withEarlierFallback } from '../src/modules/market-data/infrastructure/sources/edgar-facts';
import { fundamentalSeries } from '../src/modules/market-data/infrastructure/sources/edgar-fundamentals';
import { parseYahooSplits } from '../src/modules/market-data/infrastructure/sources/yahoo.connector';
import { marketCap, priceOver, yearAverage } from '../src/modules/metrics/domain/fundamentals';
import type { TS } from '../src/modules/metrics/domain/math/time-series';

const d = isoToDay;
type Raw = { start?: string; end: string; val: number; filed: string; form: string };
const facts = (gaap: Record<string, Record<string, Raw[]>>, dei: Record<string, Record<string, Raw[]>> = {}): CompanyFacts => ({
  facts: {
    'us-gaap': Object.fromEntries(Object.entries(gaap).map(([c, units]) => [c, { units }])),
    dei: Object.fromEntries(Object.entries(dei).map(([c, units]) => [c, { units }])),
  },
});
const flow = (start: string, end: string, val: number, filed = '2024-02-01'): Raw => ({ start, end, val, filed, form: '10-Q' });
const point = (end: string, val: number, filed = '2024-02-01', form = '10-K'): Raw => ({ end, val, filed, form });
const fiscal2023 = [flow('2023-01-01', '2023-03-31', 10), flow('2023-04-01', '2023-06-30', 20), flow('2023-07-01', '2023-09-30', 30), { ...flow('2023-01-01', '2023-12-31', 100), form: '10-K' }];

describe('EDGAR company facts', () => {
  it('keeps 10-K/10-Q facts, prefers the first concept and the latest filing', () => {
    const body = facts({ Assets: { USD: [point('2023-12-31', 1, '2024-02-01'), point('2023-12-31', 2, '2024-05-01', '10-Q'), point('2023-12-31', 9, '2024-03-01', '8-K')] } });
    assert.deepEqual(instantPoints(readFacts(body, 'us-gaap', ['Assets'], 'USD')), [[d('2023-12-31'), 2]]);
    const ranked: Fact[] = [{ end: 5, val: 1, filed: 1, rank: 1 }, { end: 5, val: 7, filed: 0, rank: 0 }];
    assert.deepEqual(instantPoints(ranked), [[5, 7]]);
  });

  it('undoes only the splits after each filing', () => {
    const splits = [{ day: d('2022-06-06'), ratio: 20 }];
    const eps: Fact[] = [{ end: 1, val: 40, filed: d('2022-04-29'), rank: 0 }, { end: 1, val: 2, filed: d('2022-07-29'), rank: 0 }];
    assert.deepEqual(adjustForSplits(eps, splits, 'perShare').map((f) => f.val), [2, 2]);
    assert.deepEqual(adjustForSplits(eps.map((f) => ({ ...f, val: 10 })), splits, 'shares').map((f) => f.val), [200, 10]);
  });

  it('derives the fourth quarter and takes reported years as TTM at their end', () => {
    const fs = readFacts(facts({ Revenues: { USD: [...fiscal2023, flow('2024-01-01', '2024-03-31', 50)] } }), 'us-gaap', ['Revenues'], 'USD');
    assert.deepEqual(quarterValues(fs).map((q) => q.val), [10, 20, 30, 40, 50]);
    assert.deepEqual(ttmPoints(fs), [[d('2023-12-31'), 100], [d('2024-03-31'), 140]]);
  });

  it('builds liabilities, debt and shares from fallbacks', () => {
    const body = facts(
      {
        LiabilitiesAndStockholdersEquity: { USD: [point('2023-12-31', 100)] },
        StockholdersEquity: { USD: [point('2023-12-31', 30)] },
        LongTermDebtNoncurrent: { USD: [point('2023-12-31', 20)] },
        LongTermDebtCurrent: { USD: [point('2023-12-31', 5)] },
        CommercialPaper: { USD: [point('2023-12-31', 2)] },
      },
      { EntityCommonStockSharesOutstanding: { shares: [point('2024-01-20', 1000, '2024-02-01')] } },
    );
    const series = new Map(fundamentalSeries(body, [{ day: d('2024-06-10'), ratio: 4 }]));
    assert.deepEqual(series.get('liabilities'), [[d('2023-12-31'), 70]]);
    assert.deepEqual(series.get('debt'), [[d('2023-12-31'), 27]]);
    assert.deepEqual(series.get('shares'), [[d('2024-01-20'), 4000]]);
  });

  it('uses a fallback tag only before the preferred one starts', () => {
    assert.deepEqual(withEarlierFallback([[100, 5], [190, 6]], [[10, 1], [96, 2], [100, 9], [190, 9]]), [[10, 1], [100, 5], [190, 6]]);
  });

  it('parses Yahoo split events', () => {
    const body = { chart: { result: [{ events: { splits: { a: { date: 1718026200, numerator: 10, denominator: 1 }, b: { date: 1189517400, numerator: 3, denominator: 2 } } } }] } };
    assert.deepEqual(parseYahooSplits(body).map((s) => s.ratio), [1.5, 10]);
  });
});

describe('valuation helpers', () => {
  const daily = (v: number[], start = 100): TS => ({ t: v.map((_, i) => start + i), v });

  it('carries quarterly values onto price days and skips negative earnings', () => {
    const price = daily([10, 10, 20, 20]);
    assert.deepEqual(priceOver(price, { t: [101, 103], v: [2, -1] }), { t: [101, 102], v: [5, 10] });
    assert.deepEqual(marketCap(price, { t: [102], v: [3] }), { t: [102, 103], v: [60, 60] });
  });

  it('averages each value with the one a year earlier', () => {
    assert.deepEqual(yearAverage({ t: [0, 91, 182, 273, 365], v: [10, 1, 1, 1, 30] }), { t: [365], v: [20] });
  });
});
