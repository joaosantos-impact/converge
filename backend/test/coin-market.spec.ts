import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { joinHistory, thin, toDaily } from '../src/modules/prices/domain/coin-market';

const DAY = 86_400_000;

describe('coin market history', () => {
  it('keeps the last value of each UTC day, oldest first', () => {
    const s = toDaily([[10 * DAY, 1], [10 * DAY + 5, 2], [11 * DAY, 3], [11 * DAY + 1, NaN], [12 * DAY + 9, 4]]);
    assert.deepEqual(s, { t: [10, 11, 12], v: [2, 3, 4] });
  });

  it('puts exchange history before the recent one when both are the same coin', () => {
    const older = { t: [1, 2, 3, 4], v: [10, 11, 12, 13] };
    const recent = { t: [3, 4, 5], v: [12.5, 13, 14] };
    assert.deepEqual(joinHistory(older, recent), { t: [1, 2, 3, 4, 5], v: [10, 11, 12.5, 13, 14] });
  });

  it('ignores exchange history of a namesake coin with another price', () => {
    const recent = { t: [3, 4], v: [1, 1.1] };
    assert.deepEqual(joinHistory({ t: [1, 2, 3], v: [50, 60, 70] }, recent), recent);
    assert.deepEqual(joinHistory({ t: [], v: [] }, recent), recent);
  });

  it('thins a sparkline to evenly spaced points ending on the last one', () => {
    const out = thin(Array.from({ length: 168 }, (_, i) => i), 42);
    assert.equal(out.length, 42);
    assert.equal(out[0], 0);
    assert.equal(out[41], 167);
  });
});
