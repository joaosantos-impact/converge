/**
 * An ingest run: a set of jobs requested together. Workers report each job;
 * the run closes once every job has reported.
 */

/** A run still marked "running" after this long is assumed dead (crash, redeploy). */
export const STALE_RUN_MS = 3 * 60 * 60 * 1000;

export type RunStatus = 'ok' | 'partial' | 'failed';

export type RunTrigger = 'cron' | 'cli' | 'api';

export interface RunSummary {
  runId: string;
  status: RunStatus | 'running' | 'skipped';
  jobsTotal: number;
  jobsOk: number;
  jobsFailed: number;
  jobsSkipped: number;
  seriesWritten: number;
  pointsWritten: number;
  errors: Record<string, string>;
}

/** A run as listed by the API. */
export interface IngestRunRecord {
  id: string;
  trigger: string;
  status: string;
  startedAt: Date;
  finishedAt: Date | null;
  jobsTotal: number;
  jobsOk: number;
  jobsFailed: number;
  jobsSkipped: number;
  seriesWritten: number;
  pointsWritten: number;
  errors: Record<string, string>;
}

export function finalStatus(ok: number, failed: number): RunStatus {
  if (failed === 0) return 'ok';
  return ok > 0 ? 'partial' : 'failed';
}

export function isComplete(run: Pick<RunSummary, 'jobsTotal' | 'jobsOk' | 'jobsFailed' | 'jobsSkipped'>): boolean {
  return run.jobsOk + run.jobsFailed + run.jobsSkipped >= run.jobsTotal;
}
