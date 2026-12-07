import { Inject, Injectable, Logger } from '@nestjs/common';
import type Redis from 'ioredis';
import { REDIS } from '../../../../shared/redis/redis.module';
import { LruCache } from '../../../../shared/cache/lru-cache';
import { DataVersion } from '../../application/ports/data-version';
import { ResultCache } from '../../application/ports/result-cache';

const L1_TTL_MS = 15 * 60 * 1000;
const L2_TTL_S = 24 * 60 * 60;

/**
 * Two-level cache for computed metrics: an in-process LRU (L1) in front of
 * Redis (L2), both keyed by the data version. Any API instance or worker that
 * computes a result shares it with the others through Redis.
 */
@Injectable()
export class TieredResultCache extends ResultCache {
  private readonly log = new Logger(TieredResultCache.name);
  private readonly l1 = new LruCache<unknown>(L1_TTL_MS, 400);

  constructor(
    private readonly version: DataVersion,
    @Inject(REDIS) private readonly redis: Redis | null,
  ) {
    super();
  }

  async get<T>(key: string, compute: () => Promise<T>): Promise<T> {
    const versioned = `v${await this.version.current()}:${key}`;
    return this.l1.get(versioned, () => this.fromRedisOr(versioned, compute)) as Promise<T>;
  }

  async refresh<T>(key: string, compute: () => Promise<T>): Promise<T> {
    const versioned = `v${await this.version.current()}:${key}`;
    const value = await compute();
    await this.write(versioned, value);
    return value;
  }

  clearLocal() {
    this.l1.clear();
  }

  private async fromRedisOr<T>(key: string, compute: () => Promise<T>): Promise<T> {
    const cached = await this.read<T>(key);
    if (cached !== undefined) return cached;
    const value = await compute();
    await this.write(key, value);
    return value;
  }

  private async read<T>(key: string): Promise<T | undefined> {
    if (!this.redis) return undefined;
    const raw = await this.redis.get(redisKey(key)).catch(() => null);
    return raw === null ? undefined : (JSON.parse(raw) as T);
  }

  private async write(key: string, value: unknown) {
    if (!this.redis) return;
    await this.redis.set(redisKey(key), JSON.stringify(value), 'EX', L2_TTL_S).catch((err: Error) => this.log.warn(`write ${key}: ${err.message}`));
  }
}

const redisKey = (key: string) => `converge:metrics:${key}`;
