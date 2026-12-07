import type { CoinMarket } from '../../domain/coin-market';

/** The market data provider could not be reached or refused the request. */
export class CoinMarketSourceError extends Error {}

export interface RawHistory {
  price: [number, number][];
  marketCap: [number, number][];
  volume: [number, number][];
}

/** Coin prices, market caps and volumes from a market data provider. */
export abstract class CoinMarketSource {
  /** Coins by market cap, `perPage` per page (1-based); or only `ids` when given. */
  abstract markets(page: number, perPage: number, ids?: string[]): Promise<CoinMarket[]>;
  /** Daily history of the last `days` days. */
  abstract history(id: string, days: number): Promise<RawHistory>;
}
