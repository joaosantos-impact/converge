import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { hasRole } from '../../../../shared/config/process-roles';
import { PrismaService } from '../../../../shared/database/prisma.service';
import { SyncQueue } from '../../application/ports/sync-queue';
import { UserSyncService } from '../../application/user-sync.service';

const CONNECTION_ERROR = /connection terminated|connection timeout|ECONNRESET|socket hang up/i;

function isConnectionError(err: unknown): boolean {
  const message = err instanceof Error ? err.message : String(err);
  return CONNECTION_ERROR.test(message) || (err as { cause?: Error })?.cause?.message?.includes('Connection terminated') === true;
}

/**
 * Every 8 hours, in processes with the scheduler role: with a queue, enqueue every user (workers sync in parallel);
 * without, sync them here one by one. Never overlaps; retries once after a
 * dropped database connection (e.g. Neon closing idle connections).
 */
@Injectable()
export class SyncScheduler {
  private readonly log = new Logger(SyncScheduler.name);
  private running = false;

  constructor(
    private readonly userSync: UserSyncService,
    private readonly queue: SyncQueue,
    private readonly prisma: PrismaService,
  ) {}

  @Cron('0 */8 * * *')
  async run() {
    if (!hasRole('scheduler')) return;
    if (this.running) return this.log.log('[CRON] Sync already running, skipping.');
    this.running = true;
    this.log.log('[CRON] Starting background sync for all users...');
    try {
      await this.withReconnect(() => this.syncEveryone());
    } finally {
      this.running = false;
    }
  }

  private async syncEveryone() {
    const started = Date.now();
    if (!this.queue.distributed) {
      const r = await this.userSync.syncAll();
      return this.log.log(`[CRON] Completed in ${Date.now() - started}ms — users: ${r.users}, synced: ${r.synced}, failed: ${r.failed}`);
    }
    const users = await this.userSync.usersToSync();
    for (const userId of users) await this.queue.add(userId, false).catch((err) => this.log.warn(`[CRON] Failed to enqueue user ${userId}:`, err));
    await this.userSync.cleanup();
    this.log.log(`[CRON] Enqueued ${users.length} users in ${Date.now() - started}ms`);
  }

  private async withReconnect(task: () => Promise<void>) {
    try {
      await task();
    } catch (error) {
      if (!isConnectionError(error)) return this.log.error('[CRON] Fatal error:', error);
      this.log.warn('[CRON] Connection error, reconnecting and retrying once...');
      try {
        await this.prisma.$disconnect();
        await this.prisma.$connect();
        await new Promise((r) => setTimeout(r, 1000));
        await task();
      } catch (retryErr) {
        this.log.error('[CRON] Fatal error after retry:', retryErr);
      }
    }
  }
}
