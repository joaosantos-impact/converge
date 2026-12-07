import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { isoToDay } from '../src/modules/market-data/domain/days';
import { cumsum, ema, lagDays, quantile, rollingStd, rollingSum, sma, TS, zip } from '../src/modules/metrics/domain/math/time-series';
import { crossings, rsi } from '../src/modules/metrics/domain/math/indicators';
import { ols } from '../src/modules/metrics/domain/math/regression';
import { computeRisk, positionBetween, quantileRegressionRisk } from '../src/modules/metrics/domain/math/risk';
import { aggregateRisk, regressionRisk, RISK_INDICATORS, RiskIndicator, totalCryptoMcap } from '../src/modules/metrics/domain/risk-models';
import { METRICS } from '../src/modules/metrics/domain/definitions';
import type { MetricContext } from '../src/modules/metrics/domain/definitions/types';
import { assetsFor } from '../src/modules/metrics/domain/asset-scope';
import { compactChart, roundSig } from '../src/modules/metrics/domain/chart-compaction';
import { cryptoRiskDashboard, cryptoRiskHistory } from '../src/modules/metrics/domain/crypto-risk-dashboard';
import { CATEGORY_MIN } from '../src/modules/metrics/domain/risk-models';

const s = (v: number[], t0 = 0): TS => ({ t: v.map((_, i) => t0 + i), v });
const close = (a: number, b: number, eps = 1e-9) => assert.ok(Math.abs(a - b) < eps, `${a} ≉ ${b}`);

describe('time-series helpers', () => {
  it('sma waits for a full window and skips gaps', () => {
    assert.deepEqual(sma(s([1, 2, 3, 4]), 2).v, [NaN, 1.5, 2.5, 3.5]);
    assert.deepEqual(sma(s([1, NaN, 3, 4]), 2).v.slice(1), [NaN, NaN, 3.5]);
  });

  it('ema is seeded with the sma and converges to a constant', () => {
    const e = ema(s([2, 4, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6]), 3);
    assert.ok(Number.isNaN(e.v[1]));
    assert.equal(e.v[2], 4);
    close(e.v[3], 5);
    close(e.v[19], 6, 1e-4);
  });

  it('rolling std and sum tolerate a leading NaN', () => {
    const r = rollingStd(s([NaN, 1, 2, 3, 4]), 3);
    assert.ok(Number.isNaN(r.v[2]));
    close(r.v[3], 1);
    assert.deepEqual(rollingSum(s([NaN, 1, 2, 3]), 2).v, [NaN, NaN, 3, 5]);
  });

  it('zip inner-joins on days; lagDays is as-of', () => {
    const a = { t: [1, 2, 3], v: [10, 20, 30] };
    const b = { t: [2, 3, 4], v: [1, 2, 3] };
    assert.deepEqual(zip(a, b, (x, y) => x / y), { t: [2, 3], v: [20, 15] });
    assert.deepEqual(lagDays({ t: [0, 2, 5], v: [1, 2, 3] }, 2).v, [NaN, 1, 2]);
    assert.deepEqual(cumsum(s([1, 2, 3])).v, [1, 3, 6]);
  });

  it('quantile interpolates', () => {
    assert.equal(quantile([1, 2, 3, 4, 5], 0.5), 3);
    assert.equal(quantile([0, 10], 0.25), 2.5);
  });
});

describe('indicators', () => {
  it('rsi is 100 on a rising series and 0 on a falling one', () => {
    const up = rsi(s(Array.from({ length: 30 }, (_, i) => i + 1)));
    const down = rsi(s(Array.from({ length: 30 }, (_, i) => 30 - i)));
    assert.equal(up.v[29], 100);
    assert.equal(down.v[29], 0);
  });

  it('crossings finds the direction', () => {
    assert.deepEqual(crossings([0, 1, 2, 3], [1, 2, 3, 1], [2, 2, 2, 2]), [
      { t: 2, dir: 1 },
      { t: 3, dir: -1 },
    ]);
  });

  it('ols recovers a line', () => {
    const r = ols([0, 1, 2, 3], [1, 3, 5, 7]);
    close(r.a, 1);
    close(r.b, 2);
    close(r.r2, 1);
  });
});

describe('risk', () => {
  it('positionBetween clamps and supports log scale', () => {
    assert.equal(positionBetween(5, 0, 10, 'linear'), 0.5);
    assert.equal(positionBetween(20, 0, 10, 'linear'), 1);
    close(positionBetween(10, 1, 100, 'log'), 0.5);
  });

  it('fixed and quantile bands', () => {
    const r = computeRisk(s([0, 25, 50, 75, 100]), { scale: 'linear', lower: { from: 'quantile', q: 0 }, upper: { from: 'value', value: 100 } });
    assert.deepEqual(r.risk.v, [0, 0.25, 0.5, 0.75, 1]);
  });

  it('quantile regression risk needs two years', () => {
    assert.equal(quantileRegressionRisk(s(Array.from({ length: 700 }, (_, i) => i + 1))), null);
    const r = quantileRegressionRisk(s(Array.from({ length: 800 }, (_, i) => (i + 1) * (1 + 0.3 * Math.sin(i / 40)))));
    assert.ok(r);
    assert.ok(r.risk.v.every((x) => x >= 0 && x <= 1));
  });

  it('aggregates by category with minimum counts; social is optional', () => {
    const ind = (id: string, category: RiskIndicator['category'], weight: 0 | 1): RiskIndicator => ({ id, title: id, category, weight, method: '', compute: async () => ({ t: [], v: [] }) });
    const one = (v: number) => ({ t: [0, 1], v: [v, v] });
    const items = [
      { ind: ind('p1', 'price', 1), risk: one(0.2) },
      { ind: ind('p2', 'price', 1), risk: one(0.4) },
      { ind: ind('p3', 'price', 1), risk: { t: [1], v: [0.6] } },
      { ind: ind('p0', 'price', 0), risk: one(1) }, // weight 0: ignored
      { ind: ind('o1', 'onchain', 1), risk: one(0.5) },
      { ind: ind('o2', 'onchain', 1), risk: one(0.5) },
      { ind: ind('o3', 'onchain', 1), risk: one(0.8) },
    ];
    const { categories, summary } = aggregateRisk(items);
    assert.ok(Number.isNaN(categories.price.v[0])); // only 2 of 3 on day 0
    close(categories.price.v[1], 0.4);
    close(categories.onchain.v[1], 0.6);
    assert.ok(Number.isNaN(categories.social.v[1]));
    close(summary.v[1], 0.5);
    assert.ok(Number.isNaN(summary.v[0]));
  });
});

describe('metrics service helpers', () => {
  it('rounds to significant digits', () => {
    assert.equal(roundSig(123456.789), 123457);
    assert.equal(roundSig(0.000123456789, 3), 0.000123);
    assert.equal(roundSig(NaN), null);
  });

  it('asset scopes exclude stablecoins', () => {
    assert.deepEqual(assetsFor('btc-eth'), ['btc', 'eth']);
    assert.ok(!assetsFor('crypto').includes('usdt'));
    assert.deepEqual(assetsFor('none'), []);
  });
});

/** Synthetic market: a growing price with 4-year cycles, plus every other series as a positive wiggle. */
function syntheticContext(asset = 'btc'): MetricContext {
  const start = isoToDay('2010-07-18');
  const end = isoToDay('2026-12-01');
  const days = Array.from({ length: end - start }, (_, i) => start + i);
  const cache = new Map<string, TS>();
  const gen = (id: string): TS => {
    let seed = [...id].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
    const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32);
    const phase = rnd() * 6;
    const first = id.startsWith('bnf') || id.startsWith('deribit') ? days.length - 40 : id === 'alt.fng' ? 2700 : 0;
    const t = days.slice(first);
    const v = t.map((d) => {
      const x = (d - start) / 365;
      const cycle = Math.sin((2 * Math.PI * (d - isoToDay('2012-03-01'))) / 1461 + (id.includes('PriceUSD') ? 0 : phase));
      return Math.exp(1 + 0.8 * x + 1.5 * cycle + 0.05 * (rnd() - 0.5));
    });
    return { t, v: id === 'alt.fng' ? v.map((x, i) => 50 + 40 * Math.sin(i / 50)) : v };
  };
  const series = async (id: string) => {
    if (!cache.has(id)) cache.set(id, gen(id));
    return cache.get(id)!;
  };
  return { asset, series, price: (a) => series(`cm.${a}.PriceUSD`) };
}

describe('metric definitions', () => {
  it('slugs are unique and exist in the ITC catalog', () => {
    const slugs = METRICS.map((m) => m.slug);
    assert.equal(new Set(slugs).size, slugs.length);
    const tsv = readFileSync(join(__dirname, '../../../docs/revamp/catalogo-metricas.tsv'), 'utf8');
    const catalog = new Set(tsv.split('\n').slice(1).map((l) => l.split('\t')[0]));
    const missing = slugs.filter((x) => !catalog.has(x));
    assert.deepEqual(missing, []);
  });

  for (const m of METRICS) {
    it(`${m.slug} computes on synthetic data`, async () => {
      const ctx = syntheticContext(m.assets === 'us-state' ? 'us-ca' : m.assets === 'stock' ? 'aapl' : m.assets === 'btc-eth' || m.assets === 'crypto' || m.assets === 'altcoin' ? 'eth' : 'btc');
      const out = await m.compute(ctx);
      const c = out.chart;
      if (c.kind === 'time') {
        for (const p of c.panes) {
          for (const l of p.series) {
            assert.equal(l.x.length, l.y.length, `${l.label}: x/y length`);
            if (l.y2) assert.equal(l.y2.length, l.x.length);
            if (l.colorBy) assert.ok(l.colorBy.every((v) => v >= 0 && v <= 1));
            for (let i = 1; i < l.x.length; i++) assert.ok(l.x[i] > l.x[i - 1], `${l.label}: x ascending`);
          }
          // A series on the right axis follows that axis's scale; only risk (0–1) uses one.
          for (const l of p.series) {
            if (l.axis === 'right') assert.ok(p.right, `${l.label}: right axis declared`);
            const log = l.axis === 'right' ? p.right?.yScale === 'log' : p.yScale === 'log';
            if (log) assert.ok(l.y.every((v) => !Number.isFinite(v) || v > 0), `${l.label}: log scale needs > 0`);
          }
        }
      } else if (c.kind === 'heatmap') {
        assert.equal(c.values.length, c.rows.length);
        for (const row of c.values) assert.equal(row.length, c.cols.length);
      } else if (c.kind === 'table') {
        for (const row of c.rows) assert.equal(row.values.length, c.columns.length);
      } else if (c.kind === 'map') {
        assert.equal(new Set(c.areas.map((a) => a.id)).size, c.areas.length, 'map area ids are unique');
        for (const a of c.areas) assert.ok(a.value === null || Number.isFinite(a.value), `${a.label}: finite value`);
      } else {
        for (const ser of c.series) assert.equal(ser.values.length, c.categories.length);
      }
      compactChart(c);
      if (c.kind === 'time') for (const l of c.panes.flatMap((p) => p.series)) assert.equal(l.x.length, l.y.length, `${l.label}: x/y length after compaction`);
      assert.doesNotThrow(() => JSON.stringify(out));
    });
  }

  it('thinning a long line keeps x and y on the same days, last point included', () => {
    const n = 20001;
    const x = Array.from({ length: n }, (_, i) => i);
    const chart = { kind: 'time' as const, xType: 'days' as const, panes: [{ height: 1, yScale: 'linear' as const, format: 'num' as const, series: [{ label: 'l', x, y: x.map((i) => i * 2), style: 'line' as const }] }] };
    compactChart(chart);
    const l = chart.panes[0].series[0];
    assert.ok(l.x.length <= 8001);
    assert.equal(l.x.length, l.y.length);
    assert.equal(l.x[l.x.length - 1], n - 1);
    l.x.forEach((xi, i) => assert.equal(l.y[i], xi * 2));
  });

  it('risk dashboard publishes every category on synthetic data', async () => {
    assert.ok(RISK_INDICATORS.filter((i) => i.weight > 0 && i.category === 'price').length >= CATEGORY_MIN.price);
    const d = await cryptoRiskDashboard(syntheticContext(), CATEGORY_MIN);
    assert.ok(d.summary !== null && d.summary >= 0 && d.summary <= 1);
    assert.equal(d.indicators.length, RISK_INDICATORS.length);
  });

  it('includes BTC and market-cap risk indicators in the price category, with unique ids', () => {
    const ids = RISK_INDICATORS.map((i) => i.id);
    assert.equal(new Set(ids).size, ids.length);
    for (const id of ['btc-risk', 'btc-regression', 'mcap-risk', 'mcap-regression']) {
      assert.equal(RISK_INDICATORS.find((i) => i.id === id)?.category, 'price', id);
    }
  });

  it('risk history puts every indicator on one daily grid', async () => {
    const h = await cryptoRiskHistory(syntheticContext(), CATEGORY_MIN);
    assert.equal(h.indicators.length, RISK_INDICATORS.length);
    for (let i = 1; i < h.t.length; i++) assert.equal(h.t[i] - h.t[i - 1], 1);
    assert.equal(h.price.length, h.t.length);
    for (const ind of h.indicators) {
      assert.equal(ind.v.length, h.t.length, ind.id);
      assert.ok(ind.v.every((v) => v === null || (v >= 0 && v <= 1)), `${ind.id}: risk in [0, 1]`);
      assert.ok(ind.v.some((v) => v !== null), `${ind.id}: has values`);
    }
  });
});

describe('market-cap and regression risk', () => {
  it('total market cap adds coins from their first day and skips stablecoins', async () => {
    const one = (t: number[], v: number) => ({ t, v: t.map(() => v) });
    const data: Record<string, TS> = {
      'cm.btc.CapMrktCurUSD': one([0, 1, 2, 3, 4, 5, 6, 7, 8, 9], 100),
      'cm.eth.CapMrktCurUSD': one([3, 4, 5], 10), // stops at day 5: carried to day 8 at most
      'cm.usdt.CapMrktCurUSD': one([0, 1, 2, 3, 4, 5, 6, 7, 8, 9], 1000),
      'cm.wbtc.CapMrktCurUSD': one([0, 1, 2, 3, 4, 5, 6, 7, 8, 9], 1000),
    };
    const ctx: MetricContext = { asset: 'btc', series: async (id) => data[id] ?? { t: [], v: [] }, price: async () => ({ t: [], v: [] }) };
    const m = await totalCryptoMcap(ctx);
    assert.deepEqual(m.v, [100, 100, 100, 110, 110, 110, 110, 110, 110, 100]);
  });

  it('regression risk is 0 on the low band and 1 on the high band', () => {
    // A power law plus a sine wiggle: the wiggle's peaks sit on the high band, its troughs on the low band.
    const days = Array.from({ length: 2000 }, (_, i) => isoToDay('2012-01-01') + i);
    const wiggle = days.map((_, i) => Math.sin(i / 40));
    const p: TS = { t: days, v: days.map((d, i) => 10 ** (-17 + 5.8 * Math.log10(d - isoToDay('2009-01-03')) + 0.3 * wiggle[i])) };
    const r = regressionRisk(p);
    assert.equal(r.v.length, p.v.length);
    assert.ok(r.v.every((x) => x >= 0 && x <= 1));
    const hi = wiggle.indexOf(Math.max(...wiggle));
    const lo = wiggle.indexOf(Math.min(...wiggle));
    assert.ok(r.v[hi] > 0.95 && r.v[lo] < 0.05, `${r.v[hi]} ${r.v[lo]}`);
  });
});
