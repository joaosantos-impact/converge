import { Injectable, Logger } from '@nestjs/common';
import { changeSince } from '../../portfolio/domain/holdings';
import type { StoredExchangeAccount } from '../../exchanges/domain/exchange-account';
import { redundantSnapshots } from '../domain/snapshot-thinning';
import { ACCOUNTS_IN_PARALLEL, cooldownLeft, cooldownMessage, isStale, SYNC_COOLDOWN_MS } from '../domain/sync-policy';
import { AccountSyncService } from './account-sync.service';
import { AccountSyncRepository } from './ports/account-sync.repository';
import { SnapshotRepository } from './ports/snapshot.repository';
import { SyncLogRepository } from './ports/sync-log.repository';

export type SyncOutcome =
  | { kind: 'done'; synced: number; failed: number; totalValue: number }
  | { kind: 'cooling-down'; message: string; retryAfter: number };

const HOUR_MS = 60 * 60 * 1000;
/** Snapshots older than this are thinned to one per day. */
const SNAPSHOT_FULL_DETAIL_MS = 7 * 24 * HOUR_MS;
const LOGS_KEPT_AFTER_SYNC = 50;
const LOGS_KEPT_BY_CLEANUP = 20;

/** A user's sync: every active account, then a portfolio snapshot. Also the periodic sync of all users. */
@Injectable()
export class UserSyncService {
  private readonly log = new Logger(UserSyncService.name);

  constructor(
    private readonly accounts: AccountSyncRepository,
    private readonly accountSync: AccountSyncService,
    private readonly logs: SyncLogRepository,
    private readonly snapshots: SnapshotRepository,
  ) {}

  async status(userId: string) {
    let last = await this.logs.latest(userId);
    if (last && isStale(last)) last = await this.logs.fail(last.id);
    return {
      lastSync: last && { startedAt: last.startedAt, finishedAt: last.finishedAt, status: last.status, synced: last.synced, failed: last.failed },
      canSync: !last || cooldownLeft(last.startedAt) === 0,
      nextSyncAt: last ? new Date(last.startedAt.getTime() + SYNC_COOLDOWN_MS) : null,
      cooldownMs: SYNC_COOLDOWN_MS,
    };
  }

  /** Milliseconds until the user may sync again. */
  async cooldown(userId: string): Promise<number> {
    const last = await this.logs.latest(userId);
    return last ? cooldownLeft(last.startedAt) : 0;
  }

  async sync(userId: string, opts: { skipCooldown?: boolean } = {}): Promise<SyncOutcome> {
    const wait = opts.skipCooldown ? 0 : await this.cooldown(userId);
    if (wait > 0) return { kind: 'cooling-down', message: cooldownMessage(wait), retryAfter: wait };
    const logId = await this.logs.start(userId);
    try {
      const outcome = await this.syncAccountsOf(userId);
      await this.logs.complete(logId, outcome.synced, outcome.failed);
      if (outcome.accounts > 0) this.logs.trim(userId, LOGS_KEPT_AFTER_SYNC).catch((err) => this.log.error(`Cleanup failed for user ${userId}:`, err));
      return { kind: 'done', synced: outcome.synced, failed: outcome.failed, totalValue: outcome.totalValue };
    } catch (err) {
      this.log.error('Sync failed:', err);
      await this.logs.fail(logId);
      throw err;
    }
  }

  usersToSync(): Promise<string[]> {
    return this.accounts.usersWithActiveAccounts();
  }

  /** Sync every user one after the other (when there is no queue), then clean up. */
  async syncAll(): Promise<{ users: number; synced: number; failed: number }> {
    const users = await this.usersToSync();
    this.log.log(`[CRON] Found ${users.length} users with active accounts`);
    const total = { users: users.length, synced: 0, failed: 0 };
    for (const userId of users) {
      try {
        const result = await this.syncInBackground(userId);
        total.synced += result.synced;
        total.failed += result.failed;
      } catch (error) {
        this.log.error(`[CRON] Failed to sync user ${userId}:`, error);
        total.failed++;
      }
    }
    await this.cleanup();
    return total;
  }

  /** Thin old snapshots to one per day and trim every user's sync logs. */
  async cleanup(): Promise<void> {
    const redundant = redundantSnapshots(await this.snapshots.olderThan(new Date(Date.now() - SNAPSHOT_FULL_DETAIL_MS)));
    if (redundant.length > 0) {
      await this.snapshots.delete(redundant);
      this.log.log(`[CRON] Aggregated ${redundant.length} old snapshots`);
    }
    for (const userId of await this.logs.usersWithLogs()) await this.logs.trim(userId, LOGS_KEPT_BY_CLEANUP);
  }

  private async syncAccountsOf(userId: string) {
    const accounts = await this.accounts.activeAccounts(userId);
    if (accounts.length === 0) return { accounts: 0, synced: 0, failed: 0, totalValue: 0 };
    const { synced, failed } = await this.syncInChunks(accounts);
    return { accounts: accounts.length, synced, failed, totalValue: await this.recordSnapshot(userId) };
  }

  private async syncInChunks(accounts: StoredExchangeAccount[]): Promise<{ synced: number; failed: number }> {
    let synced = 0;
    let failed = 0;
    for (let i = 0; i < accounts.length; i += ACCOUNTS_IN_PARALLEL) {
      const chunk = accounts.slice(i, i + ACCOUNTS_IN_PARALLEL);
      const results = await Promise.allSettled(chunk.map((a) => this.accountSync.sync(a)));
      results.forEach((r, j) => {
        if (r.status === 'fulfilled') return synced++;
        failed++;
        this.log.error(`Sync failed for ${chunk[j].name}:`, r.reason);
      });
    }
    return { synced, failed };
  }

  /** Cron path: accounts one by one, and a snapshot and log only if something synced. */
  private async syncInBackground(userId: string): Promise<{ synced: number; failed: number }> {
    let synced = 0;
    let failed = 0;
    for (const account of await this.accounts.activeAccounts(userId)) {
      await this.accountSync.sync(account).then(() => synced++, () => failed++);
    }
    if (synced > 0) {
      await this.recordSnapshot(userId);
      await this.logs.record(userId, synced, failed);
    }
    return { synced, failed };
  }

  /** Snapshot of the total value, with the change since an hour ago. Returns the total. */
  private async recordSnapshot(userId: string): Promise<number> {
    const total = await this.accounts.totalValue(userId);
    const { change, percent } = changeSince(total, await this.snapshots.valueAt(userId, new Date(Date.now() - HOUR_MS)));
    await this.snapshots.create(userId, total, change, percent);
    return total;
  }
}
