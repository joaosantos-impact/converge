import { Global, Inject, Logger, Module, OnApplicationShutdown } from '@nestjs/common';
import Redis from 'ioredis';

/** Shared Redis connection, or null when REDIS_URL is not set (callers fall back to memory). */
export const REDIS = Symbol('REDIS');

export function createRedis(url = process.env.REDIS_URL): Redis | null {
  if (!url) return null;
  const client = new Redis(url, { lazyConnect: false, maxRetriesPerRequest: 2, enableOfflineQueue: false });
  const log = new Logger('Redis');
  client.on('error', (err) => log.warn(err.message));
  return client;
}

@Global()
@Module({
  providers: [{ provide: REDIS, useFactory: () => createRedis() }],
  exports: [REDIS],
})
export class RedisModule implements OnApplicationShutdown {
  constructor(@Inject(REDIS) private readonly redis: Redis | null) {}

  async onApplicationShutdown() {
    await this.redis?.quit().catch(() => undefined);
  }
}
