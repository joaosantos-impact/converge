import { BullModule } from '@nestjs/bullmq';
import { DynamicModule, Module, Provider } from '@nestjs/common';
import type Redis from 'ioredis';
import { REDIS } from '../../shared/redis/redis.module';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { AuthModule } from '../auth/auth.module';
import { ExchangesCoreModule } from '../exchanges/exchanges-core.module';
import { AccountSyncService } from './application/account-sync.service';
import { AccountSyncRepository } from './application/ports/account-sync.repository';
import { SnapshotRepository } from './application/ports/snapshot.repository';
import { SyncLogRepository } from './application/ports/sync-log.repository';
import { SyncQueue } from './application/ports/sync-queue';
import { ScanLog } from './application/ports/scan-log';
import { MemoryScanLog, RedisScanLog } from './infrastructure/scan-log/redis-scan-log';
import { UserSyncService } from './application/user-sync.service';
import { PrismaAccountSyncRepository } from './infrastructure/persistence/prisma-account-sync.repository';
import { PrismaSnapshotRepository } from './infrastructure/persistence/prisma-snapshot.repository';
import { PrismaSyncLogRepository } from './infrastructure/persistence/prisma-sync-log.repository';
import { bullmqConnection } from './infrastructure/queue/bullmq-connection';
import { BullmqSyncQueue, SYNC_QUEUE_NAME } from './infrastructure/queue/bullmq-sync.queue';
import { InProcessSyncQueue } from './infrastructure/queue/in-process-sync.queue';
import { SyncJobProcessor } from './infrastructure/queue/sync-job.processor';
import { SyncScheduler } from './infrastructure/scheduling/sync.scheduler';
import { SyncController } from './presentation/http/sync.controller';

const CORE_PROVIDERS: Provider[] = [
  { provide: AccountSyncRepository, useClass: PrismaAccountSyncRepository },
  { provide: SyncLogRepository, useClass: PrismaSyncLogRepository },
  { provide: SnapshotRepository, useClass: PrismaSnapshotRepository },
  { provide: ScanLog, useFactory: (redis: Redis | null) => (redis ? new RedisScanLog(redis) : new MemoryScanLog()), inject: [REDIS] },
  AccountSyncService,
  UserSyncService,
  SyncScheduler,
];

/** With REDIS_URL: a BullMQ queue and its processor. Without: syncs run in this process. */
function queueSetup(): Pick<DynamicModule, 'imports' | 'providers'> {
  if (!process.env.REDIS_URL) return { imports: [], providers: [{ provide: SyncQueue, useClass: InProcessSyncQueue }] };
  return {
    imports: [
      BullModule.forRootAsync({
        imports: [ConfigModule],
        useFactory: (config: ConfigService) => bullmqConnection(config.get<string>('REDIS_URL')),
        inject: [ConfigService],
      }),
      BullModule.registerQueue({ name: SYNC_QUEUE_NAME }),
    ],
    providers: [{ provide: SyncQueue, useClass: BullmqSyncQueue }, SyncJobProcessor],
  };
}

@Module({})
export class SyncModule {
  /**
   * Cached: Nest identifies dynamic modules by reference, and two instances
   * duplicated the routes and ran the cron twice per tick.
   */
  private static instance?: DynamicModule;

  static forRoot(): DynamicModule {
    if (SyncModule.instance) return SyncModule.instance;
    const queue = queueSetup();
    SyncModule.instance = {
      module: SyncModule,
      imports: [AuthModule, ExchangesCoreModule, ...(queue.imports ?? [])],
      controllers: [SyncController],
      providers: [...CORE_PROVIDERS, ...(queue.providers ?? [])],
      exports: [UserSyncService, SyncQueue],
    };
    return SyncModule.instance;
  }
}
