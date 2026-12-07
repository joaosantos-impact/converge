import { InjectQueue } from '@nestjs/bullmq';
import { Injectable, OnModuleDestroy } from '@nestjs/common';
import { Queue } from 'bullmq';
import { EnqueueResult, JobState, SyncQueue } from '../../application/ports/sync-queue';

export const SYNC_QUEUE_NAME = 'sync';

export interface SyncJobData {
  userId: string;
  skipCooldown: boolean;
}

const jobId = (userId: string) => `sync-${userId}`;
const PENDING = new Set(['waiting', 'delayed', 'active']);

/** One job per user at a time (the job id is the user's); workers run SyncJobProcessor. */
@Injectable()
export class BullmqSyncQueue extends SyncQueue implements OnModuleDestroy {
  readonly distributed = true;

  constructor(@InjectQueue(SYNC_QUEUE_NAME) private readonly queue: Queue<SyncJobData>) {
    super();
  }

  async onModuleDestroy() {
    await this.queue.close();
  }

  async add(userId: string, skipCooldown: boolean): Promise<EnqueueResult> {
    if (PENDING.has((await this.jobState(userId)) ?? '')) return { kind: 'busy', message: 'Sync já em curso ou na fila.' };
    await this.queue.add('sync-user', { userId, skipCooldown }, {
      jobId: jobId(userId),
      removeOnComplete: { count: 100 },
      attempts: 2,
      backoff: { type: 'exponential', delay: 30_000 },
    });
    return { kind: 'queued', jobId: jobId(userId) };
  }

  async state(userId: string): Promise<JobState> {
    const state = await this.jobState(userId);
    if (state === 'waiting' || state === 'delayed') return 'queued';
    return state === 'active' ? 'active' : null;
  }

  private async jobState(userId: string): Promise<string | null> {
    try {
      const job = await this.queue.getJob(jobId(userId));
      return job ? await job.getState() : null;
    } catch {
      return null;
    }
  }
}
