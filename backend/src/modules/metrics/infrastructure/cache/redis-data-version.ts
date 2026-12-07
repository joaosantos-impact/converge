import { Inject, Injectable } from '@nestjs/common';
import type Redis from 'ioredis';
import { REDIS } from '../../../../shared/redis/redis.module';
import { DataVersion } from '../../application/ports/data-version';

const KEY = 'converge:metrics:data-version';
/** How long a process trusts the version it last read (bounds staleness after an ingest). */
const MEMO_MS = 5_000;

/** DataVersion shared through Redis; per-process without it. Old keys are not deleted, they expire. */
@Injectable()
export class RedisDataVersion extends DataVersion {
  private local = 0;
  private memo: { value: number; at: number } | null = null;

  constructor(@Inject(REDIS) private readonly redis: Redis | null) {
    super();
  }

  async current(): Promise<number> {
    if (!this.redis) return this.local;
    if (this.memo && Date.now() - this.memo.at < MEMO_MS) return this.memo.value;
    const value = Number(await this.redis.get(KEY).catch(() => null)) || 0;
    this.memo = { value, at: Date.now() };
    return value;
  }

  async bump(): Promise<number> {
    if (!this.redis) return ++this.local;
    const value = await this.redis.incr(KEY);
    this.memo = { value, at: Date.now() };
    return value;
  }
}
