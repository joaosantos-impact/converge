import type { SnapshotRef } from '../../domain/snapshot-thinning';

export abstract class SnapshotRepository {
  /** Value of the latest snapshot at or before `at`. */
  abstract valueAt(userId: string, at: Date): Promise<number | null>;
  abstract create(userId: string, totalUsdValue: number, totalPnl: number, totalPnlPercent: number): Promise<void>;
  /** All users' snapshots older than `cutoff`, oldest first. */
  abstract olderThan(cutoff: Date): Promise<SnapshotRef[]>;
  abstract delete(ids: string[]): Promise<void>;
}
