import type { IngestJob, SeriesData, SourceId } from '../../domain/series';

export interface FetchContext {
  /** Fetch from this day onwards; undefined means full history. */
  sinceDay?: number;
  /** Today's day number (injectable for tests / snapshots). */
  today: number;
  env: Record<string, string | undefined>;
}

/** One outside source (Coin Metrics, FRED, ...). */
export interface SourceConnector<P = any> {
  source: SourceId;
  /** Env var that must be set; if missing, jobs of this source are skipped. */
  requiresEnv?: string;
  fetch(job: IngestJob<P>, ctx: FetchContext): Promise<SeriesData[]>;
}
