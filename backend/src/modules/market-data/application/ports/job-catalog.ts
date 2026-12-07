import type { IngestJob } from '../../domain/series';

/** Everything the platform ingests. */
export abstract class JobCatalog {
  abstract all(): IngestJob[];
  abstract find(key: string): IngestJob | undefined;
}
