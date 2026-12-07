/** A key-value store every API instance sees (Redis), so they share one copy of provider data. */
export abstract class SharedStore {
  abstract get<T>(key: string): Promise<T | undefined>;
  abstract set(key: string, value: unknown, ttlSeconds: number): Promise<void>;
  /** Takes a short lock; false when another instance holds it. */
  abstract claim(key: string, ttlMs: number): Promise<boolean>;
}
