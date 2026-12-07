/** A user can start a sync this long after the previous one started. */
export const SYNC_COOLDOWN_MS = 5 * 60 * 1000;
/** A sync still "running" after this long is assumed dead (crashed process). */
export const STALE_RUNNING_MS = 10 * 60 * 1000;
/** Accounts synced in parallel for one user (exchange rate limits). */
export const ACCOUNTS_IN_PARALLEL = 2;

export interface SyncLogEntry {
  id: string;
  startedAt: Date;
  finishedAt: Date | null;
  status: string;
  synced: number;
  failed: number;
}

export function isStale(log: SyncLogEntry, now = Date.now()): boolean {
  return log.status === 'running' && now - log.startedAt.getTime() > STALE_RUNNING_MS;
}

/** Milliseconds until a sync started at `startedAt` allows the next one (0 = now). */
export function cooldownLeft(startedAt: Date, now = Date.now()): number {
  return Math.max(0, SYNC_COOLDOWN_MS - (now - startedAt.getTime()));
}

export function cooldownMessage(waitMs: number): string {
  const minutes = Math.max(1, Math.ceil(waitMs / 60000));
  return `Aguarda ${minutes} minuto${minutes > 1 ? 's' : ''} antes de sincronizar novamente.`;
}
