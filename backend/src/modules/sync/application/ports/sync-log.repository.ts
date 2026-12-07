import type { SyncLogEntry } from '../../domain/sync-policy';

export abstract class SyncLogRepository {
  abstract latest(userId: string): Promise<SyncLogEntry | null>;
  abstract start(userId: string): Promise<string>;
  abstract complete(id: string, synced: number, failed: number): Promise<void>;
  /** Marks a sync failed and returns its log. */
  abstract fail(id: string): Promise<SyncLogEntry>;
  /** A finished sync recorded in one go (cron). */
  abstract record(userId: string, synced: number, failed: number): Promise<void>;
  /** Keep only the `keep` most recent logs of the user. */
  abstract trim(userId: string, keep: number): Promise<void>;
  abstract usersWithLogs(): Promise<string[]>;
}
