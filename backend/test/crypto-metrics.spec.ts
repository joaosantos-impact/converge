import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { parseAppRanks } from '../src/modules/market-data/infrastructure/sources/apple.connector';
import { extendCapWithPrice, marketCapGroups, totalCap } from '../src/modules/metrics/domain/crypto-market';
import { CoinData, indexPortfolio, topWeights } from '../src/modules/metrics/domain/crypto-portfolios';
import { dayOf } from '../src/modules/metrics/domain/math/calendar';
import { supertrend } from '../src/modules/metrics/domain/math/supertrend';
import type { TS } from '../src/modules/metrics/domain/math/time-series';

const daily = (values: number[], start = 10_000): TS => ({ t: values.map((_, i) => start + i), v: values });

describe('crypto market aggregates', () => {
  it('groups chain copies under their coin and drops wrapped coins', () => {
    const g = marketCapGroups(['btc', 'wbtc', 'usdt', 'usdt_eth', 'usdt_trx', 'leo_eos', 'leo_eth']);
    assert.deepEqual([...g], [['btc', ['btc']], ['usdt', ['usdt']], ['leo', ['leo_eos', 'leo_eth']]]);
  });

  it('sums caps by day and leaves excluded coins out', () => {
    const caps = new Map([['btc', daily([10, 20])], ['eth', daily([1, 2])], ['sol', daily([5], 10_001)]]);
    assert.deepEqual(totalCap(caps), { t: [10_000, 10_001], v: [11, 27] });
    assert.deepEqual(totalCap(caps, ['btc']).v, [1, 7]);
  });

  it('carries a stale cap forward with the price at the last implied supply', () => {
    const price = daily([2, 2, 4, ...Array(10).fill(1)]);
    const cap = daily([200, 200]); // supply 100, stops on day 2
    const out = extendCapWithPrice(cap, price);
    assert.equal(out.t.length, price.t.length);
    assert.deepEqual(out.v.slice(0, 3), [200, 200, 400]);
    assert.equal(out.v.at(-1), 100);
    // A cap that keeps up with the price is left alone.
    const fresh = daily(Array(13).fill(5));
    assert.equal(extendCapWithPrice(fresh, price), fresh);
  });
});

describe('crypto index portfolios', () => {
  const flat = (start: number, days: number, value: number) => daily(Array(days).fill(value), start);
  const start = dayOf(2021, 0);
  const coins: CoinData[] = [
    { coin: 'a', price: daily(Array.from({ length: 60 }, (_, i) => 1 + i / 59), start), cap: flat(start, 60, 300) },
    { coin: 'b', price: flat(start, 60, 1), cap: flat(start, 60, 100) },
    { coin: 'c', price: flat(start, 60, 5), cap: flat(start, 60, 1) },
  ];

  it('weights the largest coins by cap or equally', () => {
    const byCap = topWeights(coins, start, 2, 'cap');
    assert.deepEqual([...byCap.values()], [0.75, 0.25]);
    assert.deepEqual([...topWeights(coins, start, 2, 'equal').values()], [0.5, 0.5]);
  });

  it('compounds through monthly rebalances', () => {
    const grid = Array.from({ length: 60 }, (_, i) => start + i);
    const v = indexPortfolio(coins, grid, 2, 'equal').v;
    assert.equal(v[0], 1);
    // Equal weights in January (a: 1 → 1 + 31/59), reset to equal on 1 February (a: → 2).
    const a31 = 1 + 31 / 59;
    const expected = (0.5 * a31 + 0.5) * (0.5 * (2 / a31) + 0.5);
    assert.ok(Math.abs(v[59] - expected) < 1e-9, `ended at ${v[59]}, expected ${expected}`);
  });
});

describe('supertrend', () => {
  it('follows a rally and flips on a crash', () => {
    const up = Array.from({ length: 60 }, (_, i) => 100 + i);
    const st = supertrend(daily([...up, ...Array.from({ length: 30 }, (_, i) => 150 - i * 4)]));
    assert.equal(st.direction[59], 1);
    assert.ok(st.line.v[59] < 159);
    assert.equal(st.direction.at(-1), -1);
    assert.ok(Number.isNaN(st.line.v[0]));
  });
});

describe('Apple App Store ranks', () => {
  it('finds tracked apps by id and leaves absent ones out', () => {
    const feed = (ids: string[]) => ({ feed: { entry: ids.map((id) => ({ id: { attributes: { 'im:id': id } } })) } });
    assert.deepEqual([...parseAppRanks(feed(['1', '2', '886427730']))], [['coinbase', 3]]);
    assert.equal(parseAppRanks(feed(['1'])).size, 0);
    assert.equal(parseAppRanks({}).size, 0);
  });
});
