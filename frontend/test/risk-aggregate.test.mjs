// Run with: npm test -w frontend (Node strips the TypeScript types of the imported module).
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { aggregateRisk, defaultSelection, renormalize, sma } from '../lib/risk-aggregate.ts';

const history = {
  t: [0, 1, 2, 3],
  price: [1, 2, 3, 4],
  categoryMin: { price: 2, onchain: 1, social: 1 },
  indicators: [
    { id: 'p1', title: 'P1', category: 'price', weight: 1, v: [0.2, 0.4, 0.6, null] },
    { id: 'p2', title: 'P2', category: 'price', weight: 1, v: [0.4, 0.6, 0.8, 0.8] },
    { id: 'o1', title: 'O1', category: 'onchain', weight: 1, v: [null, 0.2, 0.2, 0.2] },
    { id: 's1', title: 'S1', category: 'social', weight: 0, v: [1, 1, 1, 1] },
  ],
};
const none = { movingAverage: 0, renormalize: false };
const near = (a, b) => a.forEach((x, i) => (Number.isNaN(b[i]) ? assert.ok(Number.isNaN(x), `${i}: ${x}`) : assert.ok(Math.abs(x - b[i]) < 1e-9, `${i}: ${x} vs ${b[i]}`)));

describe('risk aggregation', () => {
  it('selects weight-1 indicators by default', () => {
    assert.deepEqual([...defaultSelection(history)].sort(), ['o1', 'p1', 'p2']);
  });

  it('category needs its minimum count of indicators that day', () => {
    // price needs 2 values: day 3 has only p2
    near(aggregateRisk(history, defaultSelection(history), 'price', none), [0.3, 0.5, 0.7, NaN]);
  });

  it('the minimum shrinks to the number selected', () => {
    near(aggregateRisk(history, new Set(['p2']), 'price', none), [0.4, 0.6, 0.8, 0.8]);
  });

  it('summary averages categories and needs price and on-chain', () => {
    near(aggregateRisk(history, defaultSelection(history), 'summary', none), [NaN, 0.35, 0.45, NaN]);
    // social joins when selected
    near(aggregateRisk(history, new Set(['p1', 'p2', 'o1', 's1']), 'summary', none), [NaN, 0.5666666666666667, 0.6333333333333333, NaN]);
  });

  it('moving average and re-normalisation', () => {
    near(sma([1, 2, 3, 4, 5], 2), [NaN, 1.5, 2.5, 3.5, 4.5]);
    near(renormalize([2, 4, NaN, 6]), [0, 0.5, NaN, 1]);
    near(aggregateRisk(history, new Set(['p2']), 'price', { movingAverage: 0, renormalize: true }), [0, 0.5, 1, 1]);
  });
});
