/**
 * Run market-data ingestion from the command line (backfills, debugging):
 *
 *   npm run ingest                         # everything, incremental
 *   npm run ingest -- --full               # ignore stored data, refetch all history
 *   npm run ingest -- --source fred,yahoo  # only some sources
 *   npm run ingest -- --job cm.onchain     # only jobs whose key starts with this
 *   npm run ingest -- --enqueue            # publish the jobs to Kafka for the ingest workers, and exit
 *
 * Uses DATABASE_URL like the API. Runs no HTTP, cron or consumers itself.
 */
import * as path from 'path';
import * as dotenv from 'dotenv';

dotenv.config({ path: path.resolve(process.cwd(), '..', '.env') });
dotenv.config({ path: path.resolve(process.cwd(), '.env') });

// This process only runs the command: no worker roles.
process.env.PROCESS_ROLES = 'none';

import 'reflect-metadata';
import { Module } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { MESSAGE_BUS, MessageBus } from '../../../../shared/messaging/message-bus';
import { MessagingModule } from '../../../../shared/messaging/messaging.module';
import { PrismaModule } from '../../../../shared/database/prisma.module';
import { IngestOptions, IngestService } from '../../application/ingest.service';
import { MarketDataCoreModule } from '../../market-data.module';
import type { SourceId } from '../../domain/series';

@Module({ imports: [PrismaModule, MessagingModule, MarketDataCoreModule] })
class IngestCliModule {}

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

async function main() {
  const app = await NestFactory.createApplicationContext(IngestCliModule, { logger: ['log', 'warn', 'error'] });
  const opts: IngestOptions = {
    trigger: 'cli',
    full: process.argv.includes('--full'),
    sources: arg('source')?.split(',') as SourceId[] | undefined,
    jobs: arg('job')?.split(','),
  };
  try {
    const ingest = app.get(IngestService);
    if (process.argv.includes('--enqueue')) {
      if (app.get<MessageBus>(MESSAGE_BUS).adapter !== 'kafka') throw new Error('--enqueue needs Kafka (set KAFKA_BROKERS)');
      console.log(JSON.stringify(await ingest.requestRun(opts), null, 2));
      return;
    }
    const summary = await ingest.runNow(opts);
    console.log(JSON.stringify(summary, null, 2));
    process.exitCode = summary.status === 'ok' ? 0 : 1;
  } finally {
    await app.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
