import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { MetricResult } from '../src/modules/metrics/domain/chart-spec';
import { metricPreview, sampleIndices } from '../src/modules/metrics/domain/metric-preview';

const base = { slug: 'x', title: 'X', category: 'c', subcategory: 's', description: '', asset: null, assets: [], asOf: 10 };

describe('metric previews', () => {
  it('samples a long line down and keeps the latest value', () => {
    const s = sampleIndices(1000, 90);
    assert.equal(s.length, 90);
    assert.equal(s.at(-1), 999);
    assert.deepEqual(sampleIndices(3, 90), [0, 1, 2]);
  });

  it('previews the risk line on 0-1 when the pane has a risk axis', () => {
    const r: MetricResult = {
      ...base,
      chart: {
        kind: 'time', xType: 'date',
        panes: [{ height: 1, yScale: 'log', format: 'usd', right: { yScale: 'linear', format: 'risk' }, series: [
          { label: 'price', x: [1, 2], y: [10, 20], style: 'line' },
          { label: 'risk', x: [1, 2], y: [0.2, 0.3], style: 'line', axis: 'right' },
        ] }],
      },
    };
    const p = metricPreview(r);
    assert.deepEqual(p.values, [0.2, 0.3]);
    assert.deepEqual(p.domain, [0, 1]);
    assert.deepEqual(p.headline, { value: 0.3, format: 'risk' });
  });

  it('previews the first visible left-axis line with its last value as headline', () => {
    const r: MetricResult = {
      ...base,
      chart: {
        kind: 'time', xType: 'date',
        panes: [{ height: 1, yScale: 'log', format: 'usd', right: { yScale: 'linear', format: 'pct' }, series: [
          { label: 'other', x: [1, 2], y: [0.2, 0.3], style: 'line', axis: 'right' },
          { label: 'hidden', x: [1, 2], y: [5, 6], style: 'line', hidden: true },
          { label: 'price', x: [1, 2, 3], y: [10, 20, 30], style: 'line' },
        ] }],
      },
    };
    const p = metricPreview(r);
    assert.equal(p.shape, 'line');
    assert.deepEqual(p.values, [10, 20, 30]);
    assert.equal(p.log, true);
    assert.deepEqual(p.headline, { value: 30, format: 'usd' });
  });

  it('prefers the first stat as headline and turns tables into a grid', () => {
    const r: MetricResult = {
      ...base,
      stats: [{ label: 'Mediana', value: 4, format: 'num' }],
      chart: { kind: 'table', columns: [{ label: 'a', format: 'pct' }], rows: [{ label: 'r', values: [1, null] }] },
    };
    const p = metricPreview(r);
    assert.equal(p.shape, 'grid');
    assert.deepEqual(p.grid, [[1, null]]);
    assert.deepEqual(p.headline, { value: 4, format: 'num', label: 'Mediana' });
  });
});
