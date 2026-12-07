import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { MarketDataCoreModule } from '../market-data/market-data.module';
import { DashboardsService } from './application/dashboards.service';
import { MetricContextFactory } from './application/metric-context.factory';
import { MetricsCacheWarmer } from './application/metrics-cache.warmer';
import { MetricsService } from './application/metrics.service';
import { DataVersion } from './application/ports/data-version';
import { ResultCache } from './application/ports/result-cache';
import { SeriesReader } from './application/ports/series-reader';
import { RedisDataVersion } from './infrastructure/cache/redis-data-version';
import { TieredResultCache } from './infrastructure/cache/tiered-result-cache';
import { MarketDataSeriesReader } from './infrastructure/market-data/market-data-series.reader';
import { IngestRunCompletedConsumer } from './infrastructure/messaging/ingest-run-completed.consumer';
import { MetricsController } from './presentation/http/metrics.controller';

/** Metric computation and caching (no HTTP), for API and worker processes. */
@Module({
  imports: [MarketDataCoreModule],
  providers: [
    { provide: SeriesReader, useClass: MarketDataSeriesReader },
    { provide: DataVersion, useClass: RedisDataVersion },
    { provide: ResultCache, useClass: TieredResultCache },
    MetricContextFactory,
    MetricsService,
    DashboardsService,
    MetricsCacheWarmer,
    IngestRunCompletedConsumer,
  ],
  exports: [MetricsService, DashboardsService],
})
export class MetricsCoreModule {}

@Module({
  imports: [MetricsCoreModule, AuthModule],
  controllers: [MetricsController],
})
export class MetricsModule {}
