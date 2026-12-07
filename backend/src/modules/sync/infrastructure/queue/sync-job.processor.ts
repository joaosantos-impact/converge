import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { Job } from 'bullmq';
import { UserSyncService } from '../../application/user-sync.service';
import { SYNC_QUEUE_NAME, SyncJobData } from './bullmq-sync.queue';

@Processor(SYNC_QUEUE_NAME, { concurrency: 3 })
export class SyncJobProcessor extends WorkerHost {
  private readonly log = new Logger(SyncJobProcessor.name);

  constructor(private readonly userSync: UserSyncService) {
    super();
  }

  /** A sync still cooling down fails the job, so BullMQ retries it later. */
  async process(job: Job<SyncJobData>) {
    this.log.log(`Processing sync job for user ${job.data.userId}`);
    const outcome = await this.userSync.sync(job.data.userId, { skipCooldown: job.data.skipCooldown });
    if (outcome.kind === 'cooling-down') throw new Error(outcome.message);
    return { success: true, synced: outcome.synced, failed: outcome.failed, totalValue: outcome.totalValue };
  }
}
