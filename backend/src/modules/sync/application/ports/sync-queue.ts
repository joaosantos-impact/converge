export type EnqueueResult =
  | { kind: 'queued'; jobId: string }
  /** Running in this process (no queue). */
  | { kind: 'started' }
  | { kind: 'busy'; message: string; retryAfter?: number }
  | { kind: 'failed'; message: string };

export type JobState = 'queued' | 'active' | null;

/** Where user syncs are requested: a Redis queue with workers, or this process. */
export abstract class SyncQueue {
  /** True when a queue with workers processes the jobs. */
  abstract readonly distributed: boolean;
  abstract add(userId: string, skipCooldown: boolean): Promise<EnqueueResult>;
  abstract state(userId: string): Promise<JobState>;
}
