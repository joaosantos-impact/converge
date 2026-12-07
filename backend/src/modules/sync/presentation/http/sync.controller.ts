import { Controller, Get, HttpException, HttpStatus, InternalServerErrorException, Logger, Post, UseGuards, UseInterceptors } from '@nestjs/common';
import { CurrentUser } from '../../../../shared/http/current-user.decorator';
import { IdempotencyInterceptor } from '../../../../shared/http/idempotency/idempotency.interceptor';
import { AuthGuard } from '../../../auth/presentation/http/auth.guard';
import { SyncQueue } from '../../application/ports/sync-queue';
import { UserSyncService } from '../../application/user-sync.service';

type User = { id: string };

@Controller('api/sync')
@UseGuards(AuthGuard)
export class SyncController {
  private readonly log = new Logger(SyncController.name);

  constructor(
    private readonly userSync: UserSyncService,
    private readonly queue: SyncQueue,
  ) {}

  /** Last sync and whether a new one may start; a queued or running job shows as running. */
  @Get()
  async status(@CurrentUser() user: User) {
    const status = await this.userSync.status(user.id);
    const jobStatus = await this.queue.state(user.id);
    if (!jobStatus) return status;
    const base = status.lastSync ?? { startedAt: new Date(), finishedAt: null, synced: 0, failed: 0 };
    return { ...status, jobStatus, canSync: false, lastSync: { ...base, status: 'running' as const } };
  }

  @Post()
  @UseInterceptors(IdempotencyInterceptor)
  async request(@CurrentUser() user: User) {
    const result = await this.queue.add(user.id, false);
    switch (result.kind) {
      case 'queued':
        return { jobId: result.jobId, status: 'queued' };
      case 'started':
        return { success: true, status: 'started' };
      case 'busy':
        throw new HttpException({ error: result.message, retryAfter: result.retryAfter }, HttpStatus.TOO_MANY_REQUESTS);
      case 'failed':
        this.log.error(`Error syncing exchanges: ${result.message}`);
        throw new InternalServerErrorException('Erro ao sincronizar exchanges');
    }
  }
}
