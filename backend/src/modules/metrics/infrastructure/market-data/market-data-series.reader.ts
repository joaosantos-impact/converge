import { Injectable } from '@nestjs/common';
import { SeriesRepository } from '../../../market-data/application/ports/series.repository';
import { SeriesReader } from '../../application/ports/series-reader';
import type { TS } from '../../domain/math/time-series';

/** SeriesReader over the market-data module's repository. */
@Injectable()
export class MarketDataSeriesReader extends SeriesReader {
  constructor(private readonly repository: SeriesRepository) {
    super();
  }

  read(id: string): Promise<TS> {
    return this.repository.read(id);
  }
}
