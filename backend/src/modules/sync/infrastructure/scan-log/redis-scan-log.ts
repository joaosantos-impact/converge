import type Redis from 'ioredis';
import { ScanLog } from '../../application/ports/scan-log';

const KEEP_S = 60 * 24 * 3600;
const key = (accountId: string) => `converge:sync:full-scan:${accountId}`;

/** In Redis, so every worker sees it. A Redis error reads as "unknown", which only makes the next scan full. */
export class RedisScanLog extends ScanLog {
  constructor(private readonly redis: Redis) {
    super();
  }

  async lastFullScan(accountId: string): Promise<number | null> {
    const raw = await this.redis.get(key(accountId)).catch(() => null);
    return raw === null ? null : Number(raw);
  }

  async recordFullScan(accountId: string, at: number): Promise<void> {
    await this.redis.set(key(accountId), String(at), 'EX', KEEP_S).catch(() => undefined);
  }
}

/** One process without Redis (local runs, tests). */
export class MemoryScanLog extends ScanLog {
  private readonly scans = new Map<string, number>();

  lastFullScan(accountId: string): Promise<number | null> {
    return Promise.resolve(this.scans.get(accountId) ?? null);
  }

  recordFullScan(accountId: string, at: number): Promise<void> {
    this.scans.set(accountId, at);
    return Promise.resolve();
  }
}
