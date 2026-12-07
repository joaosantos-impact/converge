import type { SeriesData, SeriesPoints, SourceId, StoredSeries } from '../../domain/series';

export interface SeriesFilter {
  source?: string;
  /** Matches id or title, case-insensitive. */
  q?: string;
}

/** Where series and their points are stored. */
export abstract class SeriesRepository {
  /** Upsert the metadata and merge the points. Returns how many points were new or changed. */
  abstract write(source: SourceId, jobKey: string, data: SeriesData): Promise<number>;
  /** The day an incremental fetch of this job should start from; undefined = full history. */
  abstract jobLastDay(jobKey: string): Promise<number | undefined>;
  abstract list(filter?: SeriesFilter): Promise<StoredSeries[]>;
  abstract get(id: string): Promise<StoredSeries | null>;
  abstract read(id: string, from?: number, to?: number): Promise<SeriesPoints>;
}
