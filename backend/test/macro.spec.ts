import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { isoToDay } from '../src/modules/market-data/domain/days';
import { assetPrice, assetsFor } from '../src/modules/metrics/domain/asset-scope';
import { compactChart } from '../src/modules/metrics/domain/chart-compaction';
import type { TimeChart } from '../src/modules/metrics/domain/chart-spec';
import type { MetricContext } from '../src/modules/metrics/domain/definitions/types';
import { calendarYearReturns, dayOf, fillDaily, toMonthly } from '../src/modules/metrics/domain/math/calendar';
import { firstComponent, percentileRanks } from '../src/modules/metrics/domain/math/statistics';
import type { TS } from '../src/modules/metrics/domain/math/time-series';
import { liquidityDashboard } from '../src/modules/metrics/domain/liquidity-risk';
import { regimeAt, regimeOfYear, termYear } from '../src/modules/metrics/domain/politics';
import { indicatorRisk, readingOf, recessionDashboard, RECESSION_INDICATORS } from '../src/modules/metrics/domain/recession-risk';
import { ShillerMonthly, totalReturn } from '../src/modules/metrics/domain/sp500';

const months = (fromYear: number, n: number) => Array.from({ length: n }, (_, i) => dayOf(fromYear, i));

/** Deterministic noise in [-0.5, 0.5). */
function noise(seed: number) {
  let s = seed;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32) - 0.5;
}

/** USREC with a 12-month recession every 8 years, and a context serving monthly series on it. */
function macroContext(): { ctx: MetricContext; usrec: TS } {
  const t = months(1940, 12 * 86);
  const usrec: TS = { t, v: t.map((_, i) => (i % 96 >= 84 ? 1 : 0)) };
  const cache = new Map<string, TS>();
  const series = async (id: string): Promise<TS> => {
    if (id === 'fred.USREC') return usrec;
    if (!cache.has(id)) {
      const rnd = noise(id.length * 97);
      // Every input dips in recessions (levels trend up otherwise), so growth rates separate the regimes.
      let level = 100;
      cache.set(id, { t, v: usrec.v.map((r) => (level *= r ? 0.99 + rnd() * 0.002 : 1.004 + rnd() * 0.002)) });
    }
    return cache.get(id)!;
  };
  return { ctx: { asset: 'btc', series, price: (a) => series(`cm.${a}.PriceUSD`) }, usrec };
}

describe('calendar helpers', () => {
  it('fills weekends with the last close', () => {
    const fri = isoToDay('2024-01-05');
    const out = fillDaily({ t: [fri, fri + 3], v: [10, 11] });
    assert.deepEqual(out.v, [10, 10, 10, 11]);
    assert.deepEqual(out.t, [fri, fri + 1, fri + 2, fri + 3]);
  });

  it('buckets by month and measures calendar-year returns', () => {
    const t = [isoToDay('2020-12-31'), isoToDay('2021-06-30'), isoToDay('2021-12-31')];
    assert.deepEqual(toMonthly({ t, v: [100, 105, 110] }).v, [100, 105, 110]);
    const r = calendarYearReturns({ t, v: [100, 105, 110] });
    assert.ok(Math.abs(r.get(2021)! - 10) < 1e-9);
    assert.equal(r.has(2020), false);
  });
});

describe('TradFi prices', () => {
  it('offers crypto and TradFi assets together and reads Yahoo closes filled daily', async () => {
    const both = assetsFor('crypto-tradfi');
    assert.ok(both.includes('btc') && both.includes('gspc'));
    const fri = isoToDay('2024-01-05');
    const read = async (id: string) => (id === 'yahoo.gspc.close' ? { t: [fri, fri + 3], v: [1, 2] } : { t: [], v: [] });
    assert.equal((await assetPrice(read, 'gspc')).t.length, 4);
  });

  it('thins century-long lines but keeps crypto-length ones whole', () => {
    const long = Array.from({ length: 36_000 }, (_, i) => i);
    const short = Array.from({ length: 6_000 }, (_, i) => i);
    const chart: TimeChart = { kind: 'time', xType: 'date', panes: [{ height: 1, yScale: 'linear', format: 'num', series: [
      { label: 'a', x: long, y: long, style: 'line' },
      { label: 'b', x: short, y: short, style: 'line' },
    ] }] };
    compactChart(chart);
    const [a, b] = chart.panes[0].series;
    assert.ok(a.x.length <= 8_000 && a.x[a.x.length - 1] === 35_999);
    assert.equal(b.x.length, 6_000);
  });
});

describe('S&P 500 (Shiller)', () => {
  it('reinvests dividends in the total return', () => {
    const m: ShillerMonthly = { t: [0, 31, 59], price: [100, 100, 100], dividend: [12, 12, 12], earnings: [0, 0, 0], cpi: [1, 1, 1], gs10: [0, 0, 0] };
    const tr = totalReturn(m).v;
    assert.ok(Math.abs(tr[2] - 100 * 1.01 * 1.01) < 1e-9);
  });
});

describe('political regimes', () => {
  it('knows presidents and Congress control', () => {
    assert.deepEqual(regimeAt(isoToDay('1995-06-01')), { president: 'D', house: 'R', senate: 'R' });
    assert.deepEqual(regimeAt(isoToDay('2010-06-01')), { president: 'D', house: 'D', senate: 'D' });
    assert.deepEqual(regimeOfYear(1983), { president: 'R', house: 'D', senate: 'R' });
    assert.equal(regimeAt(isoToDay('1933-03-03'))?.president, 'R');
    assert.equal(regimeAt(isoToDay('1933-03-04'))?.president, 'D');
  });

  it('numbers the years of a presidential term', () => {
    assert.deepEqual([2021, 2022, 2023, 2024, 2025].map(termYear), [1, 2, 3, 4, 1]);
    assert.equal(termYear(1857), 1);
  });
});

describe('statistics', () => {
  it('finds the leading eigenvector', () => {
    const { vector, value } = firstComponent([[2, 0], [0, 1]]);
    assert.ok(Math.abs(Math.abs(vector[0]) - 1) < 1e-6 && Math.abs(value - 2) < 1e-6);
  });

  it('ranks values as percentiles', () => {
    assert.deepEqual(percentileRanks([3, 1, 2, NaN]).slice(0, 3), [1, 1 / 3, 2 / 3]);
  });
});

describe('macro dashboards', () => {
  it('gives recession months a higher probability than expansions', () => {
    const { ctx, usrec } = macroContext();
    return ctx.series('fred.PAYEMS').then((s) => {
      const growth: TS = { t: s.t, v: s.v.map((x, i) => (i ? (x / s.v[i - 1] - 1) * 100 : NaN)) };
      const risk = indicatorRisk(growth, usrec);
      const inRec = risk.t.map((d) => usrec.v[usrec.t.indexOf(d)] === 1);
      const avg = (flag: boolean) => { const a = risk.v.filter((_, i) => inRec[i] === flag); return a.reduce((x, y) => x + y, 0) / a.length; };
      assert.ok(avg(true) > 0.7 && avg(false) < 0.3, `${avg(true)} vs ${avg(false)}`);
    });
  });

  it('publishes a recession summary and categories in 0–1', async () => {
    const d = await recessionDashboard(macroContext().ctx);
    assert.ok(d.summary !== null && d.summary >= 0 && d.summary <= 1);
    assert.equal(d.categories.length, 4);
    assert.ok(d.chart.regions && d.chart.regions.length > 0);
  });

  it('reads each indicator in its own unit: a rate as a level, growth as a change', () => {
    const ind = (id: string) => RECESSION_INDICATORS.find((i) => i.id === id)!;
    const s = (v: number[]): TS => ({ t: v.map((_, i) => i), v });
    const unrate = readingOf(ind('UNRATE'), s([4.1, 4.4]), s([NaN, 0.3]));
    assert.deepEqual([unrate.level, unrate.levelUnit, unrate.change, unrate.changeUnit, unrate.period], [4.4, '%', 0.3, 'p.p.', 'em 3 meses']);
    const payems = readingOf(ind('PAYEMS'), s([159000, 159400]), s([0.2, NaN]));
    assert.deepEqual([payems.level, payems.change, payems.changeUnit], [null, 0.2, '%']);
    const curve = readingOf(ind('T10Y3M'), s([0.4, 0.52]), s([0.4, 0.52]));
    assert.deepEqual([curve.level, curve.levelUnit, curve.change], [0.52, 'p.p.', null]);
    assert.equal(readingOf(ind('GDPC1'), s([1]), s([0.6])).period, 'no último trimestre');
  });

  it('publishes a liquidity risk in 0–1 with positive loadings', async () => {
    const d = await liquidityDashboard(macroContext().ctx);
    assert.ok(d.value !== null && d.value >= 0 && d.value <= 1);
    assert.ok(d.loadings.reduce((s, l) => s + l.weight, 0) > 0);
  });
});
