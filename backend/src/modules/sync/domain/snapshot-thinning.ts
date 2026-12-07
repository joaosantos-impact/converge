export interface SnapshotRef {
  id: string;
  userId: string;
  timestamp: Date;
}

/** Snapshots to delete so that each user keeps one per day (the last), given snapshots in time order. */
export function redundantSnapshots(snapshots: SnapshotRef[]): string[] {
  const byUserDay = new Map<string, string[]>();
  for (const s of snapshots) {
    const key = `${s.userId}:${s.timestamp.toISOString().slice(0, 10)}`;
    byUserDay.set(key, [...(byUserDay.get(key) ?? []), s.id]);
  }
  return [...byUserDay.values()].flatMap((ids) => ids.slice(0, -1));
}
