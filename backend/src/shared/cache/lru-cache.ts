interface Entry<T> {
  at: number;
  value: Promise<T>;
}

/** In-process TTL + LRU cache that also de-duplicates concurrent computations of the same key. */
export class LruCache<T> {
  private map = new Map<string, Entry<T>>();

  constructor(
    private readonly ttlMs: number,
    private readonly max: number,
  ) {}

  get(key: string, make: () => Promise<T>): Promise<T> {
    const hit = this.map.get(key);
    if (hit && Date.now() - hit.at < this.ttlMs) return this.touch(key, hit);
    const value = make();
    this.map.set(key, { at: Date.now(), value });
    value.catch(() => this.map.delete(key));
    this.evict();
    return value;
  }

  clear() {
    this.map.clear();
  }

  private touch(key: string, hit: Entry<T>) {
    this.map.delete(key);
    this.map.set(key, hit);
    return hit.value;
  }

  private evict() {
    while (this.map.size > this.max) this.map.delete(this.map.keys().next().value as string);
  }
}
