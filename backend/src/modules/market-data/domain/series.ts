/**
 * Market data domain types.
 *
 * A point is [day, value] where `day` is the number of whole days since
 * 1970-01-01 UTC. Every series, whatever its frequency, is stored on this
 * day axis (monthly data on the first day of the month, weekly data on the
 * day the source reports).
 */
export type Point = [day: number, value: number];

export type Frequency = 'daily' | 'weekly' | 'monthly' | 'quarterly' | 'annual';

export interface SeriesMeta {
  /** Stable id, `[A-Za-z0-9._-]+`, e.g. "cm.btc.PriceUSD". */
  id: string;
  title: string;
  unit?: string;
  frequency: Frequency;
}

export interface SeriesData {
  meta: SeriesMeta;
  points: Point[];
}

export type SourceId =
  | 'coinmetrics'
  | 'fred'
  | 'yahoo'
  | 'shiller'
  | 'blockchain'
  | 'alternative'
  | 'defillama'
  | 'wikimedia'
  | 'binance-futures'
  | 'deribit'
  | 'imf'
  | 'bis'
  | 'zillow'
  | 'apple'
  | 'edgar'
  | 'bgeometrics';

/**
 * One unit of ingestion. A job yields one or more series; its key also
 * identifies those series in the DB so the next run can fetch incrementally.
 */
export interface IngestJob<P = Record<string, unknown>> {
  key: string;
  source: SourceId;
  params: P;
  /**
   * How many days before the last stored point to re-fetch on incremental
   * runs, to pick up revisions (FRED revises months back). Default 7.
   */
  refetchDays?: number;
}

export const SERIES_ID_RE = /^[A-Za-z0-9._-]+$/;

/** What is stored about a series, without its points. */
export interface StoredSeries {
  id: string;
  source: string;
  title: string;
  unit: string | null;
  frequency: string;
  firstDay: number | null;
  lastDay: number | null;
  points: number;
  lastIngestAt: Date | null;
}

/** Points as parallel arrays: `t` = day numbers ascending, `v` = values. */
export interface SeriesPoints {
  t: number[];
  v: number[];
}
