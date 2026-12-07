import { Inject, Injectable, Logger } from '@nestjs/common';
import { IngestJobRequested, makeEvent } from '../../../shared/messaging/events';
import { MESSAGE_BUS, MessageBus } from '../../../shared/messaging/message-bus';
import { TOPICS } from '../../../shared/messaging/topics';
import { IngestJobRunner, JobOutcome } from './ingest-job.runner';
import type { RunSummary, RunTrigger } from '../domain/ingest-run';
import type { IngestJob, SourceId } from '../domain/series';
import { IngestRunRepository } from './ports/ingest-run.repository';
import { JobCatalog } from './ports/job-catalog';

export interface IngestOptions {
  trigger: RunTrigger;
  /** Only these sources (default: all). */
  sources?: SourceId[];
  /** Only jobs whose key starts with one of these prefixes. */
  jobs?: string[];
  /** Ignore stored data and fetch full history. */
  full?: boolean;
}

export type IngestSummary = RunSummary;

/**
 * Ingestion use cases. A run is a set of job requests: `requestRun` publishes
 * one per job and returns; workers call `processJob` for each (see
 * IngestJobConsumer). `runNow` does the same in this process and waits, for the CLI.
 * Every stored series and every finished run is announced on the bus.
 */
@Injectable()
export class IngestService {
  private readonly log = new Logger(IngestService.name);

  constructor(
    private readonly runs: IngestRunRepository,
    private readonly runner: IngestJobRunner,
    private readonly catalog: JobCatalog,
    @Inject(MESSAGE_BUS) private readonly bus: MessageBus,
  ) {}

  async requestRun(opts: IngestOptions): Promise<{ runId: string | null; jobs: number }> {
    const jobs = selectJobs(this.catalog.all(), opts);
    if (await this.runs.hasActiveRun()) {
      this.log.warn('Ingest already running, not requesting another run');
      return { runId: null, jobs: 0 };
    }
    const runId = await this.runs.create(opts.trigger, jobs.length);
    await this.bus.publish(TOPICS.ingestRequests, jobs.map((j) => toRequestMessage(runId, j, !!opts.full)));
    this.log.log(`Run ${runId}: requested ${jobs.length} jobs`);
    return { runId, jobs: jobs.length };
  }

  async runNow(opts: IngestOptions): Promise<IngestSummary> {
    const jobs = selectJobs(this.catalog.all(), opts);
    const runId = await this.runs.create(opts.trigger, jobs.length);
    const bySource = groupBySource(jobs);
    // Sources in parallel (independent rate limits), jobs of one source in order.
    await Promise.all([...bySource.values()].map((list) => this.runSequentially(runId, list, !!opts.full)));
    return (await this.runs.get(runId))!;
  }

  /** Execute one requested job and report it. Throws on fetch errors so the bus can retry. */
  async processJob(request: IngestJobRequested): Promise<void> {
    const job = this.catalog.find(request.jobKey);
    if (!job) return this.failJob(request, new Error(`Unknown job ${request.jobKey}`));
    if (this.runner.missingEnv(job)) return this.skipJob(request.runId);
    const outcome = await this.runner.run(job, request.full);
    await this.runs.recordSuccess(request.runId, outcome.series.length, outcome.points);
    await this.announceSeries(request, outcome);
    await this.closeRunIfComplete(request.runId);
  }

  /** Record a job given up on (after retries). */
  async failJob(request: IngestJobRequested, error: Error): Promise<void> {
    this.log.error(`${request.jobKey}: ${error.message}`);
    await this.runs.recordFailure(request.runId, request.jobKey, error.message);
    await this.closeRunIfComplete(request.runId);
  }

  recentRuns(limit = 20) {
    return this.runs.recent(limit);
  }

  private async runSequentially(runId: string, jobs: IngestJob[], full: boolean) {
    for (const job of jobs) {
      const request = { runId, jobKey: job.key, source: job.source, full };
      await this.processJob(request).catch((err: Error) => this.failJob(request, err));
    }
  }

  private async skipJob(runId: string) {
    await this.runs.recordSkipped(runId);
    await this.closeRunIfComplete(runId);
  }

  private async announceSeries(request: IngestJobRequested, outcome: JobOutcome) {
    const messages = outcome.series.map((s) => ({
      key: s.id,
      value: makeEvent('market-data.series-updated', { runId: request.runId, seriesId: s.id, source: request.source, jobKey: request.jobKey, points: s.points }),
    }));
    await this.bus.publish(TOPICS.seriesUpdated, messages);
  }

  private async closeRunIfComplete(runId: string) {
    const summary = await this.runs.finishIfComplete(runId);
    if (!summary || summary.status === 'running' || summary.status === 'skipped') return;
    this.log.log(`Run ${runId} ${summary.status}: ${summary.jobsOk} ok, ${summary.jobsFailed} failed, ${summary.jobsSkipped} skipped, ${summary.pointsWritten} points`);
    const { status, jobsOk, jobsFailed, jobsSkipped, seriesWritten, pointsWritten } = summary;
    const event = makeEvent('market-data.ingest-run-completed', { runId, status, jobsOk, jobsFailed, jobsSkipped, seriesWritten, pointsWritten });
    await this.bus.publish(TOPICS.ingestRuns, [{ key: runId, value: event }]);
  }
}

function toRequestMessage(runId: string, job: IngestJob, full: boolean) {
  // Keyed by source: all jobs of one source go to one partition, so one worker at a time calls each API.
  return { key: job.source, value: makeEvent('market-data.ingest-job-requested', { runId, jobKey: job.key, source: job.source, full }) };
}

function groupBySource(jobs: IngestJob[]): Map<SourceId, IngestJob[]> {
  const out = new Map<SourceId, IngestJob[]>();
  for (const j of jobs) out.set(j.source, [...(out.get(j.source) ?? []), j]);
  return out;
}

export function ingestEnabled(env = process.env): boolean {
  if (env.MARKET_DATA_CRON === 'false') return false;
  return env.MARKET_DATA_CRON === 'true' || env.NODE_ENV === 'production';
}

export function selectJobs(all: IngestJob[], opts: Pick<IngestOptions, 'sources' | 'jobs'>): IngestJob[] {
  return all.filter(
    (j) =>
      (!opts.sources?.length || opts.sources.includes(j.source)) &&
      (!opts.jobs?.length || opts.jobs.some((prefix) => j.key.startsWith(prefix))),
  );
}
