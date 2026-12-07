import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { SyncQueue } from '../sync/application/ports/sync-queue';
import { SyncModule } from '../sync/sync.module';
import { ExchangeAccountsService } from './application/exchange-accounts.service';
import { SyncRequester } from './application/ports/sync-requester';
import { ExchangesCoreModule } from './exchanges-core.module';
import { ExchangeAccountsController } from './presentation/http/exchange-accounts.controller';

@Module({
  imports: [AuthModule, ExchangesCoreModule, SyncModule.forRoot()],
  controllers: [ExchangeAccountsController],
  providers: [
    ExchangeAccountsService,
    { provide: SyncRequester, useFactory: (queue: SyncQueue): SyncRequester => ({ requestSync: (userId, skip) => queue.add(userId, skip) }), inject: [SyncQueue] },
  ],
})
export class ExchangesModule {}
