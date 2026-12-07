import { Injectable, Logger } from '@nestjs/common';
import { EnqueueResult, JobState, SyncQueue } from '../../application/ports/sync-queue';
import { UserSyncService } from '../../application/user-sync.service';
import { cooldownMessage } from '../../domain/sync-policy';

/** Without Redis: the sync runs in this process, in the background, so the request returns at once. */
@Injectable()
export class InProcessSyncQueue extends SyncQueue {
  readonly distributed = false;
  private readonly log = new Logger(InProcessSyncQueue.name);

  constructor(private readonly userSync: UserSyncService) {
    super();
  }

  async add(userId: string, skipCooldown: boolean): Promise<EnqueueResult> {
    try {
      const wait = skipCooldown ? 0 : await this.userSync.cooldown(userId);
      if (wait > 0) return { kind: 'busy', message: cooldownMessage(wait), retryAfter: wait };
      this.userSync.sync(userId, { skipCooldown }).catch((err) => this.log.error(`Background sync failed for user ${userId}:`, err));
      return { kind: 'started' };
    } catch (err) {
      return { kind: 'failed', message: err instanceof Error ? err.message : String(err) };
    }
  }

  async state(): Promise<JobState> {
    return null;
  }
}
