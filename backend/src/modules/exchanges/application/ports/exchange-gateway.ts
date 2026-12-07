import type { ExchangeCredentials } from '../../domain/exchange-account';

export type MarketType = 'spot' | 'future';
/** How the exchange library names derivatives markets: Binance "future", Bybit/OKX "swap". */
export type ClientMarketType = MarketType | 'swap';

export interface AssetBalance {
  asset: string;
  free: number;
  locked: number;
  total: number;
}

export interface FetchedTrade {
  id: string;
  symbol: string;
  side: string;
  type: string;
  price: number;
  amount: number;
  cost: number;
  fee: number;
  feeCurrency: string;
  timestamp: Date;
  marketType: MarketType;
}

/** Called for a symbol the exchange no longer lists. */
export type DelistedHandler = (symbol: string, exchangeId: string, marketType: string) => void;

/** A connection to one account on one market type. */
export interface ExchangeSession {
  loadMarkets(): Promise<void>;
  balances(): Promise<AssetBalance[]>;
  /** Last price per symbol ("BTC/USDT"); empty if the exchange fails. */
  lastPrices(): Promise<Map<string, number>>;
  /** Base assets of the loaded spot markets with a common quote. */
  spotBaseAssets(): string[];
  /** Every trade of these assets since `since` (ms), stored under `marketType`. */
  trades(assets: string[], since: number, marketType: MarketType, onDelisted: DelistedHandler): Promise<FetchedTrade[]>;
}

/** Talks to the exchanges with plain credentials. */
export abstract class ExchangeGateway {
  abstract open(credentials: ExchangeCredentials, marketType?: ClientMarketType): ExchangeSession;
  /** Throws if the credentials cannot read the balance. */
  abstract verify(credentials: ExchangeCredentials): Promise<void>;
}
