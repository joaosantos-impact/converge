/**
 * Background process: scheduler, ingest worker and/or metrics worker, no HTTP.
 *
 *   PROCESS_ROLES=ingest-worker node dist/worker.js
 *
 * Without PROCESS_ROLES it runs every background role. Scale ingest by
 * starting more processes with the ingest-worker role (up to the number of
 * partitions of market-data.ingest-requests).
 */
import * as path from 'path';
import * as dotenv from 'dotenv';

dotenv.config({ path: path.resolve(process.cwd(), '..', '.env') });
dotenv.config({ path: path.resolve(process.cwd(), '.env') });
process.env.PROCESS_ROLES ||= 'scheduler,ingest-worker,metrics-worker';

import 'reflect-metadata';
import { Logger, Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { ScheduleModule } from '@nestjs/schedule';
import { parseRoles } from './shared/config/process-roles';
import { MarketDataCoreModule } from './modules/market-data/market-data.module';
import { MessagingModule } from './shared/messaging/messaging.module';
import { MetricsCoreModule } from './modules/metrics/metrics.module';
import { PrismaModule } from './shared/database/prisma.module';
import { RedisModule } from './shared/redis/redis.module';

@Module({
  imports: [ConfigModule.forRoot({ isGlobal: true }), ScheduleModule.forRoot(), PrismaModule, RedisModule, MessagingModule, MarketDataCoreModule, MetricsCoreModule],
})
class WorkerModule {}

async function bootstrap() {
  const roles = parseRoles(process.env.PROCESS_ROLES);
  if (roles.has('api')) throw new Error('The worker process has no HTTP API; run main.js for the api role');
  const app = await NestFactory.createApplicationContext(WorkerModule, { logger: ['log', 'warn', 'error'] });
  app.enableShutdownHooks();
  new Logger('Worker').log(`Running roles: ${[...roles].join(', ')}`);
}

bootstrap().catch((err) => {
  console.error(err);
  process.exit(1);
});
