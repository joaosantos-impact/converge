import { Logger } from '@nestjs/common';
import type Redis from 'ioredis';
import { SharedStore } from '../../application/ports/shared-store';

const PREFIX = 'converge:coins:';

/** Shared across instances. A Redis error reads as a miss, so the app falls back to the provider. */
export class RedisSharedStore extends SharedStore {
  private readonly log = new Logger(RedisSharedStore.name);

  constructor(private readonly redis: Redis) {
    super();
  }

  async get<T>(key: string): Promise<T | undefined> {
    const raw = await this.redis.get(PREFIX + key).catch(() => null);
    return raw === null ? undefined : (JSON.parse(raw) as T);
  }

  async set(key: string, value: unknown, ttlSeconds: number): Promise<void> {
    await this.redis.set(PREFIX + key, JSON.stringify(value), 'EX', ttlSeconds).catch((err: Error) => this.log.warn(`write ${key}: ${err.message}`));
  }

  async claim(key: string, ttlMs: number): Promise<boolean> {
    const ok = await this.redis.set(`${PREFIX}lock:${key}`, '1', 'PX', ttlMs, 'NX').catch(() => 'OK');
    return ok === 'OK';
  }
}

/** For a single process without Redis (local runs, tests). */
export class MemorySharedStore extends SharedStore {
  private readonly map = new Map<string, { until: number; value: unknown }>();

  get<T>(key: string): Promise<T | undefined> {
    const hit = this.map.get(key);
    if (hit && hit.until > Date.now()) return Promise.resolve(hit.value as T);
    this.map.delete(key);
    return Promise.resolve(undefined);
  }

  set(key: string, value: unknown, ttlSeconds: number): Promise<void> {
    this.map.set(key, { until: Date.now() + ttlSeconds * 1000, value });
    return Promise.resolve();
  }

  async claim(key: string, ttlMs: number): Promise<boolean> {
    if (await this.get(`lock:${key}`)) return false;
    await this.set(`lock:${key}`, true, ttlMs / 1000);
    return true;
  }
}
