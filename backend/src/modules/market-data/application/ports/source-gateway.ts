import type { IngestJob, SeriesData, SourceId } from '../../domain/series';

/** Fetches series from the outside sources. */
export abstract class SourceGateway {
  /** The env variable a source needs, if any; without it its jobs are skipped. */
  abstract requiredEnv(source: SourceId): string | undefined;
  /** Fetch a job's series from `sinceDay` onwards (undefined = full history). */
  abstract fetch(job: IngestJob, sinceDay?: number): Promise<SeriesData[]>;
}
