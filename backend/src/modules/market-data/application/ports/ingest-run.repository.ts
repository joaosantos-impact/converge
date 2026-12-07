import type { IngestRunRecord, RunSummary, RunTrigger } from '../../domain/ingest-run';

/**
 * Run bookkeeping. Reports are atomic increments, so any number of workers can
 * report on one run; `finishIfComplete` closes it exactly once.
 */
export abstract class IngestRunRepository {
  abstract create(trigger: RunTrigger, jobsTotal: number): Promise<string>;
  abstract hasActiveRun(): Promise<boolean>;
  abstract recordSuccess(runId: string, series: number, points: number): Promise<void>;
  abstract recordSkipped(runId: string): Promise<void>;
  abstract recordFailure(runId: string, jobKey: string, message: string): Promise<void>;
  /** Close the run if every job has reported. Returns the summary only to the caller that closed it. */
  abstract finishIfComplete(runId: string): Promise<RunSummary | null>;
  abstract get(runId: string): Promise<RunSummary | null>;
  abstract recent(limit: number): Promise<IngestRunRecord[]>;
}
