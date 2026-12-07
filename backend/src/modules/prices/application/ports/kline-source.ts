import type { Kline, KlineInterval } from '../../domain/kline';

/** The source could not be reached or answered with an error. */
export class KlineSourceError extends Error {}

/** Candles from an exchange. */
export abstract class KlineSource {
  /** Max candles per request. */
  abstract readonly pageSize: number;
  /** Candles of `pair` (e.g. BTCUSDT) from `startTime` (ms), at most `limit`. */
  abstract fetch(pair: string, interval: KlineInterval, startTime: number, limit: number): Promise<Kline[]>;
}
