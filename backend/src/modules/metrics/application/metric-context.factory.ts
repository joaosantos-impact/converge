import { Injectable } from '@nestjs/common';
import { LruCache } from '../../../shared/cache/lru-cache';
import { assetPrice } from '../domain/asset-scope';
import type { MetricContext } from '../domain/definitions/types';
import type { TS } from '../domain/math/time-series';
import { DataVersion } from './ports/data-version';
import { SeriesReader } from './ports/series-reader';

const SERIES_TTL_MS = 15 * 60 * 1000;

/**
 * Builds the series access a metric computes with. Raw series stay in this
 * process (large, and cheap to re-read), memoized per data version so a new
 * ingest run is picked up at once.
 */
@Injectable()
export class MetricContextFactory {
  private readonly series = new LruCache<TS>(SERIES_TTL_MS, 400);

  constructor(
    private readonly reader: SeriesReader,
    private readonly version: DataVersion,
  ) {}

  async forAsset(asset: string): Promise<MetricContext> {
    return this.build(asset, await this.version.current());
  }

  build(asset: string, version = 0): MetricContext {
    const series = (id: string) => this.series.get(`v${version}:${id}`, () => this.reader.read(id));
    const price = (a: string) => this.series.get(`v${version}:price:${a}`, () => assetPrice(series, a));
    return { asset, series, price };
  }
}
