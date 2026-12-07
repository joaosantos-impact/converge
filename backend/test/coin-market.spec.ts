import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { joinHistory, thin, toDaily } from '../src/modules/prices/domain/coin-market';
import { StaleCache } from '../src/modules/prices/application/stale-cache';
import { MemorySharedStore } from '../src/modules/prices/infrastructure/cache/redis-shared-store';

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

describe('shared coin cache', () => {
  const slow = (value: string, calls: { n: number }, fail = false) => async () => {
    calls.n++;
    if (fail) throw new Error('provider down');
    return value;
  };

  it('serves a fresh copy without calling the provider again', async () => {
    const store = new MemorySharedStore();
    const calls = { n: 0 };
    assert.equal(await new StaleCache(store).get('k', 60_000, 60, slow('a', calls)), 'a');
    // Another instance over the same store.
    assert.equal(await new StaleCache(store).get('k', 60_000, 60, slow('b', calls)), 'a');
    assert.equal(calls.n, 1);
  });

  it('refreshes a stale copy', async () => {
    const store = new MemorySharedStore();
    await store.set('k', { at: Date.now() - 10_000, value: 'old' }, 60);
    assert.equal(await new StaleCache(store).get('k', 1_000, 60, slow('new', { n: 0 })), 'new');
    assert.equal(await new StaleCache(store).get('k', 1_000, 60, slow('newer', { n: 0 })), 'new');
  });

  it('keeps serving the stale copy when the provider fails', async () => {
    const store = new MemorySharedStore();
    await store.set('k', { at: Date.now() - 10_000, value: 'old' }, 60);
    assert.equal(await new StaleCache(store).get('k', 1_000, 60, slow('x', { n: 0 }, true)), 'old');
  });

  it('lets one instance refresh while the others serve the stale copy', async () => {
    const store = new MemorySharedStore();
    await store.set('k', { at: Date.now() - 10_000, value: 'old' }, 60);
    assert.ok(await store.claim('k', 5_000)); // another instance is refreshing
    const calls = { n: 0 };
    assert.equal(await new StaleCache(store).get('k', 1_000, 60, slow('new', calls)), 'old');
    assert.equal(calls.n, 0);
  });

  it('reports the error when there is nothing to fall back on', async () => {
    await assert.rejects(new StaleCache(new MemorySharedStore()).get('k', 1_000, 60, slow('x', { n: 0 }, true)), /provider down/);
  });
});

