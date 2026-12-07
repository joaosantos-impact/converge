/**
 * What every CCXT client of the same exchange shares in this process. Exchanges limit
 * requests per IP, and all users sync from the server's IP: one token bucket per exchange
 * (and market type) keeps all clients together under the limit. Markets and tickers are
 * public, so one copy serves everyone for a while instead of being downloaded per sync.
 */

/* eslint-disable @typescript-eslint/no-explicit-any -- CCXT clients are untyped */

const MARKETS_TTL_MS = 60 * 60 * 1000;
const TICKERS_TTL_MS = 60 * 1000;

interface Timed<T> {
  at: number;
  value: Promise<T>;
}

const throttlers = new Map<string, unknown>();
const markets = new Map<string, Timed<{ markets: unknown; currencies: unknown }>>();
const tickers = new Map<string, Timed<Record<string, { last?: number }>>>();

/** "binance:spot", "bybit:swap": each has its own limit at the exchange. */
export const clientKey = (client: any) => `${client.id}:${client.options?.defaultType ?? 'spot'}`;

/** Makes the client wait in the same queue as every other client of its exchange. */
export function shareThrottler(client: any): void {
  const key = clientKey(client);
  const shared = throttlers.get(key);
  if (shared) client.throttler = shared;
  else throttlers.set(key, client.throttler);
}

/** Loads the exchange's markets once an hour and hands the same copy to every client. */
export async function loadSharedMarkets(client: any): Promise<void> {
  const loaded = await cached(markets, clientKey(client), MARKETS_TTL_MS, async () => {
    await client.loadMarkets();
    return { markets: client.markets, currencies: client.currencies };
  });
  if (client.markets !== loaded.markets) client.setMarkets(loaded.markets, loaded.currencies);
}

/** Last prices of every market, fetched at most once a minute per exchange. */
export function sharedTickers(client: any): Promise<Record<string, { last?: number }>> {
  return cached(tickers, clientKey(client), TICKERS_TTL_MS, () => client.fetchTickers());
}

function cached<T>(store: Map<string, Timed<T>>, key: string, ttlMs: number, load: () => Promise<T>): Promise<T> {
  const hit = store.get(key);
  if (hit && Date.now() - hit.at < ttlMs) return hit.value;
  const value = load();
  store.set(key, { at: Date.now(), value });
  value.catch(() => store.delete(key));
  return value;
}
