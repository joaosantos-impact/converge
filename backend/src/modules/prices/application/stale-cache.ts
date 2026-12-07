import { LruCache } from '../../../shared/cache/lru-cache';
import { SharedStore } from './ports/shared-store';

interface Entry<T> {
  at: number;
  value: T;
}

/** While one instance refreshes a key, the others serve the stale copy instead of calling the provider too. */
const REFRESH_LOCK_MS = 20_000;
/** Concurrent requests in one process share a lookup. */
const LOCAL_MS = 5_000;

/**
 * Stale-while-revalidate over the shared store: a fresh copy is served as is; a stale one is
 * refreshed by a single instance and served whenever the provider fails or another instance is on it.
 */
export class StaleCache {
  private readonly local = new LruCache<unknown>(LOCAL_MS, 500);

  constructor(private readonly store: SharedStore) {}

  get<T>(key: string, freshMs: number, keepSeconds: number, load: () => Promise<T>): Promise<T> {
    return this.local.get(key, () => this.lookup(key, freshMs, keepSeconds, load)) as Promise<T>;
  }

  private async lookup<T>(key: string, freshMs: number, keepSeconds: number, load: () => Promise<T>): Promise<T> {
    const entry = await this.store.get<Entry<T>>(key);
    if (entry && Date.now() - entry.at < freshMs) return entry.value;
    if (entry && !(await this.store.claim(key, REFRESH_LOCK_MS))) return entry.value;
    try {
      const value = await load();
      await this.store.set(key, { at: Date.now(), value }, keepSeconds);
      return value;
    } catch (err) {
      if (entry) return entry.value;
      throw err;
    }
  }
}
