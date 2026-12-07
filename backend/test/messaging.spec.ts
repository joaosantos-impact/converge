import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { InvalidEventError, makeEvent, parseEvent } from '../src/shared/messaging/events';
import { InMemoryMessageBus } from '../src/shared/messaging/in-memory-message-bus';
import { TOPICS } from '../src/shared/messaging/topics';
import { parseRoles } from '../src/shared/config/process-roles';
import { IngestService } from '../src/modules/market-data/application/ingest.service';
import { finalStatus, RunSummary } from '../src/modules/market-data/domain/ingest-run';
import type { IngestRunRepository } from '../src/modules/market-data/application/ports/ingest-run.repository';
import type { IngestJobRunner, JobOutcome } from '../src/modules/market-data/application/ingest-job.runner';
import { INGEST_JOBS, StaticJobCatalog } from '../src/modules/market-data/infrastructure/sources/job-catalog';
import { RedisDataVersion } from '../src/modules/metrics/infrastructure/cache/redis-data-version';
import { TieredResultCache } from '../src/modules/metrics/infrastructure/cache/tiered-result-cache';
import { LruCache } from '../src/shared/cache/lru-cache';

const request = (jobKey = 'fred.UNRATE') => makeEvent('market-data.ingest-job-requested', { runId: 'r1', jobKey, source: 'fred', full: false });

describe('events', () => {
  it('round-trips a valid envelope', () => {
    const e = request();
    const parsed = parseEvent(JSON.parse(JSON.stringify(e)), 'market-data.ingest-job-requested');
    assert.deepEqual(parsed.payload, e.payload);
  });
  it('rejects the wrong type, an unknown version and a bad payload', () => {
    const e = request();
    assert.throws(() => parseEvent(e, 'market-data.series-updated'), InvalidEventError);
    assert.throws(() => parseEvent({ ...e, version: 99 }, 'market-data.ingest-job-requested'), InvalidEventError);
    assert.throws(() => parseEvent({ ...e, payload: { runId: 'r1' } }, 'market-data.ingest-job-requested'), InvalidEventError);
    assert.throws(() => parseEvent('nope', 'market-data.ingest-job-requested'), InvalidEventError);
  });
});

describe('roles', () => {
  it('defaults to every role, accepts none and a list, rejects unknown roles', () => {
    assert.equal(parseRoles(undefined).size, 4);
    assert.equal(parseRoles('none').size, 0);
    assert.deepEqual([...parseRoles('api, ingest-worker')], ['api', 'ingest-worker']);
    assert.throws(() => parseRoles('api,cron'), /Unknown process role/);
  });
});

describe('in-memory bus', () => {
  it('delivers to every group, in order per key', async () => {
    const bus = new InMemoryMessageBus(1);
    const a: string[] = [];
    const b: string[] = [];
    await bus.subscribe({ topic: TOPICS.ingestRequests, groupId: 'a', handler: async (raw) => void a.push((raw as { payload: { jobKey: string } }).payload.jobKey) });
    await bus.subscribe({ topic: TOPICS.ingestRequests, groupId: 'b', handler: async (raw) => void b.push((raw as { payload: { jobKey: string } }).payload.jobKey) });
    await bus.publish(TOPICS.ingestRequests, ['j1', 'j2', 'j3'].map((k) => ({ key: 'fred', value: request(k) })));
    await bus.drain();
    assert.deepEqual(a, ['j1', 'j2', 'j3']);
    assert.deepEqual(b, ['j1', 'j2', 'j3']);
  });

  it('refuses a second subscription of the same group in one process', async () => {
    const bus = new InMemoryMessageBus(1);
    await bus.subscribe({ topic: TOPICS.ingestRuns, groupId: 'g', handler: async () => undefined });
    await assert.rejects(bus.subscribe({ topic: TOPICS.ingestRuns, groupId: 'g', handler: async () => undefined }));
  });

  it('retries, then dead-letters and gives up', async () => {
    const bus = new InMemoryMessageBus(1);
    let calls = 0;
    let gaveUp: string | null = null;
    await bus.subscribe({
      topic: TOPICS.ingestRequests,
      groupId: 'w',
      maxRetries: 2,
      deadLetterTopic: TOPICS.ingestRequestsDlq,
      handler: async () => {
        calls++;
        throw new Error('HTTP 503');
      },
      onGiveUp: async (_raw, _meta, err) => void (gaveUp = err.message),
    });
    await bus.publish(TOPICS.ingestRequests, [{ key: 'fred', value: request() }]);
    await bus.drain();
    assert.equal(calls, 3);
    assert.equal(gaveUp, 'HTTP 503');
    assert.equal(bus.deadLetters.length, 1);
    assert.equal(bus.deadLetters[0].topic, TOPICS.ingestRequestsDlq);
  });

  it('does not retry an invalid event', async () => {
    const bus = new InMemoryMessageBus(1);
    let calls = 0;
    await bus.subscribe({
      topic: TOPICS.ingestRequests,
      groupId: 'w',
      maxRetries: 5,
      handler: async (raw) => {
        calls++;
        parseEvent(raw, 'market-data.series-updated');
      },
    });
    await bus.publish(TOPICS.ingestRequests, [{ key: 'fred', value: request() }]);
    await bus.drain();
    assert.equal(calls, 1);
  });

  it('a handler that throws once succeeds on retry', async () => {
    const bus = new InMemoryMessageBus(1);
    let calls = 0;
    await bus.subscribe({ topic: TOPICS.ingestRuns, groupId: 'w', handler: async () => void (calls++ === 0 && (() => { throw new Error('blip'); })()) });
    await bus.publish(TOPICS.ingestRuns, [{ key: 'r', value: request() }]);
    await bus.drain();
    assert.equal(calls, 2);
    assert.equal(bus.deadLetters.length, 0);
  });
});

/** In-memory stand-in for the Prisma run repository. */
class FakeRuns {
  rows = new Map<string, RunSummary>();
  private n = 0;
  async create(_trigger: string, jobsTotal: number) {
    const runId = `run${++this.n}`;
    this.rows.set(runId, { runId, status: 'running', jobsTotal, jobsOk: 0, jobsFailed: 0, jobsSkipped: 0, seriesWritten: 0, pointsWritten: 0, errors: {} });
    return runId;
  }
  async hasActiveRun() {
    return [...this.rows.values()].some((r) => r.status === 'running');
  }
  async recordSuccess(id: string, series: number, points: number) {
    const r = this.rows.get(id)!;
    r.jobsOk++;
    r.seriesWritten += series;
    r.pointsWritten += points;
  }
  async recordSkipped(id: string) {
    this.rows.get(id)!.jobsSkipped++;
  }
  async recordFailure(id: string, key: string, msg: string) {
    const r = this.rows.get(id)!;
    r.jobsFailed++;
    r.errors[key] = msg;
  }
  async finishIfComplete(id: string) {
    const r = this.rows.get(id)!;
    if (r.status !== 'running' || r.jobsOk + r.jobsFailed + r.jobsSkipped < r.jobsTotal) return null;
    r.status = finalStatus(r.jobsOk, r.jobsFailed);
    return { ...r };
  }
  async get(id: string) {
    return this.rows.get(id) ?? null;
  }
  async recent() {
    return [];
  }
}

function ingestWith(failKeys: Set<string>) {
  const bus = new InMemoryMessageBus(1);
  const runs = new FakeRuns();
  const runner = {
    missingEnv: () => null,
    run: async (job: { key: string }): Promise<JobOutcome> => {
      if (failKeys.has(job.key)) throw new Error(`boom ${job.key}`);
      return { series: [{ id: `${job.key}.s`, points: 2 }], points: 2 };
    },
  } as unknown as IngestJobRunner;
  const service = new IngestService(runs as unknown as IngestRunRepository, runner, new StaticJobCatalog(), bus);
  return { bus, runs, service };
}

describe('ingest over the bus', () => {
  const jobs = INGEST_JOBS.filter((j) => j.source === 'shiller' || j.key.startsWith('fred.UNRATE') || j.key.startsWith('fred.GDP'));

  it('requests one message per job; workers complete the run once and announce it', async () => {
    const { bus, runs, service } = ingestWith(new Set(['fred.GDP']));
    const completed: unknown[] = [];
    const updated: unknown[] = [];
    await bus.subscribe({
      topic: TOPICS.ingestRequests,
      groupId: 'workers',
      maxRetries: 1,
      handler: async (raw) => service.processJob(parseEvent(raw, 'market-data.ingest-job-requested').payload),
      onGiveUp: async (raw, _m, err) => service.failJob(parseEvent(raw, 'market-data.ingest-job-requested').payload, err),
    });
    await bus.subscribe({ topic: TOPICS.ingestRuns, groupId: 'cache', handler: async (raw) => void completed.push(raw) });
    await bus.subscribe({ topic: TOPICS.seriesUpdated, groupId: 'obs', handler: async (raw) => void updated.push(raw) });

    const { runId, jobs: n } = await service.requestRun({ trigger: 'cli', jobs: jobs.map((j) => j.key) });
    assert.ok(runId);
    await bus.drain();
    const run = runs.rows.get(runId!)!;
    assert.equal(run.jobsTotal, n);
    assert.equal(run.jobsOk + run.jobsFailed, n);
    assert.equal(run.status, 'partial');
    assert.match(run.errors['fred.GDP'], /boom/);
    assert.equal(completed.length, 1);
    assert.equal(parseEvent(completed[0], 'market-data.ingest-run-completed').payload.status, 'partial');
    assert.equal(updated.length, run.jobsOk);
  });

  it('does not start a run while another is running', async () => {
    const { service } = ingestWith(new Set());
    await service.requestRun({ trigger: 'cli', jobs: ['shiller'] }); // nobody consumes: stays running
    assert.deepEqual(await service.requestRun({ trigger: 'cli', jobs: ['shiller'] }), { runId: null, jobs: 0 });
  });

  it('runNow works without consumers and reports failures', async () => {
    const { service } = ingestWith(new Set(['shiller']));
    const s = await service.runNow({ trigger: 'cli', jobs: ['shiller', 'fred.UNRATE'] });
    assert.equal(s.status, 'partial');
    assert.equal(s.jobsFailed, 1);
  });
});

describe('metrics cache', () => {
  it('LRU de-duplicates concurrent computations', async () => {
    const c = new LruCache<number>(60_000, 2);
    let n = 0;
    const make = async () => ++n;
    const [a, b] = await Promise.all([c.get('k', make), c.get('k', make)]);
    assert.equal(a, 1);
    assert.equal(b, 1);
  });

  it('a data version bump invalidates results (no Redis)', async () => {
    const version = new RedisDataVersion(null);
    const cache = new TieredResultCache(version, null);
    let n = 0;
    const compute = async () => ++n;
    assert.equal(await cache.get('m', compute), 1);
    assert.equal(await cache.get('m', compute), 1);
    await version.bump();
    assert.equal(await cache.get('m', compute), 2);
  });
});
