import type Redis from 'ioredis';

/**
 * Where idempotency records live. A record is first "pending" (the request is running)
 * and then "done" with the response, so a retry with the same key gets that response
 * instead of doing the work twice. A failed request removes its record: it may be retried.
 */
export interface StoredResponse {
  status: number;
  body: unknown;
}

export type BeginResult =
  | { kind: 'new' }
  | { kind: 'replay'; response: StoredResponse }
  | { kind: 'in-progress' }
  | { kind: 'mismatch' };

export interface IdempotencyStore {
  begin(key: string, fingerprint: string): Promise<BeginResult>;
  complete(key: string, fingerprint: string, response: StoredResponse): Promise<void>;
  abandon(key: string): Promise<void>;
}

interface IdempotencyRecord {
  fingerprint: string;
  response?: StoredResponse;
}

/** A pending record expires on its own if the process dies mid-request. */
export const PENDING_TTL_S = 60;
export const DONE_TTL_S = 24 * 60 * 60;

export function classify(rec: IdempotencyRecord, fingerprint: string): BeginResult {
  if (rec.fingerprint !== fingerprint) return { kind: 'mismatch' };
  return rec.response ? { kind: 'replay', response: rec.response } : { kind: 'in-progress' };
}

export class RedisIdempotencyStore implements IdempotencyStore {
  constructor(private readonly redis: Redis) {}

  async begin(key: string, fingerprint: string): Promise<BeginResult> {
    const ok = await this.redis.set(key, JSON.stringify({ fingerprint }), 'EX', PENDING_TTL_S, 'NX');
    if (ok === 'OK') return { kind: 'new' };
    const raw = await this.redis.get(key);
    return raw ? classify(JSON.parse(raw) as IdempotencyRecord, fingerprint) : this.begin(key, fingerprint);
  }

  async complete(key: string, fingerprint: string, response: StoredResponse): Promise<void> {
    await this.redis.set(key, JSON.stringify({ fingerprint, response }), 'EX', DONE_TTL_S);
  }

  async abandon(key: string): Promise<void> {
    await this.redis.del(key);
  }
}

/** One-process fallback when REDIS_URL is not set. */
export class MemoryIdempotencyStore implements IdempotencyStore {
  private records = new Map<string, { rec: IdempotencyRecord; expires: number }>();

  constructor(private readonly now: () => number = Date.now) {}

  async begin(key: string, fingerprint: string): Promise<BeginResult> {
    const hit = this.records.get(key);
    if (hit && hit.expires > this.now()) return classify(hit.rec, fingerprint);
    this.records.set(key, { rec: { fingerprint }, expires: this.now() + PENDING_TTL_S * 1000 });
    return { kind: 'new' };
  }

  async complete(key: string, fingerprint: string, response: StoredResponse): Promise<void> {
    this.records.set(key, { rec: { fingerprint, response }, expires: this.now() + DONE_TTL_S * 1000 });
  }

  async abandon(key: string): Promise<void> {
    this.records.delete(key);
  }
}
