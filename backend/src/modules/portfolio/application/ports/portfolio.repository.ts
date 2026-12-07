import type { AccountBalance } from '../../domain/holdings';

export interface SnapshotPoint {
  timestamp: Date;
  totalUsdValue: number;
}

/** Read access to balances and portfolio snapshots. */
export abstract class PortfolioRepository {
  /** Balances of the user's active accounts, tagged with the exchange. Optionally one asset with total > 0. */
  abstract balances(userId: string, asset?: string): Promise<AccountBalance[] | null>;
  /** Total value of the latest snapshot at or before `at`. */
  abstract valueAt(userId: string, at: Date): Promise<number | null>;
  abstract snapshotsSince(userId: string, since: Date): Promise<SnapshotPoint[]>;
}
