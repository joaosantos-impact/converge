/** Cache for computed metrics, keyed by the current data version. */
export abstract class ResultCache {
  /** The cached value, or compute and store it. */
  abstract get<T>(key: string, compute: () => Promise<T>): Promise<T>;
  /** Compute and store, replacing what is cached (cache warming). */
  abstract refresh<T>(key: string, compute: () => Promise<T>): Promise<T>;
  /** Drop this process's copies. */
  abstract clearLocal(): void;
}
