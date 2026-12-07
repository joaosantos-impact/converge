import type { TS } from '../../domain/math/time-series';

/** Reads stored series (owned by market-data). */
export abstract class SeriesReader {
  abstract read(id: string): Promise<TS>;
}
