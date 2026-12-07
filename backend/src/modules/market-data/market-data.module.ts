import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { IngestJobRunner } from './application/ingest-job.runner';
import { IngestService } from './application/ingest.service';
import { IngestRunRepository } from './application/ports/ingest-run.repository';
import { JobCatalog } from './application/ports/job-catalog';
import { SeriesRepository } from './application/ports/series.repository';
import { SourceGateway } from './application/ports/source-gateway';
import { IngestJobConsumer } from './infrastructure/messaging/ingest-job.consumer';
import { PrismaIngestRunRepository } from './infrastructure/persistence/prisma-ingest-run.repository';
import { PrismaSeriesRepository } from './infrastructure/persistence/prisma-series.repository';
import { IngestScheduler } from './infrastructure/scheduling/ingest.scheduler';
import { ConnectorGateway } from './infrastructure/sources/connector.gateway';
import { StaticJobCatalog } from './infrastructure/sources/job-catalog';
import { MarketDataController } from './presentation/http/market-data.controller';

/** Storage and ingestion (no HTTP). The scheduler and consumer only act in processes with their role. */
@Module({
  providers: [
    { provide: SeriesRepository, useClass: PrismaSeriesRepository },
    { provide: IngestRunRepository, useClass: PrismaIngestRunRepository },
    { provide: SourceGateway, useClass: ConnectorGateway },
    { provide: JobCatalog, useClass: StaticJobCatalog },
    IngestJobRunner,
    IngestService,
    IngestScheduler,
    IngestJobConsumer,
  ],
  exports: [SeriesRepository, IngestService],
})
export class MarketDataCoreModule {}

@Module({
  imports: [MarketDataCoreModule, AuthModule],
  controllers: [MarketDataController],
})
export class MarketDataModule {}
