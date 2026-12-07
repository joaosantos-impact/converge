import type { StoredTrade } from '../../domain/trade';

export interface TradeCriteria {
  accountIds: string[];
  since?: Date;
  /** Exclusive. */
  until?: Date;
  /** Base asset: matches "BTC/..." and "BTC". */
  asset?: string | null;
  marketType?: string | null;
}

export type AssetTrade = Pick<StoredTrade, 'symbol' | 'side' | 'amount' | 'cost' | 'fee' | 'feeCurrency' | 'price'>;

/** Read access to the trades synced from the user's exchanges. */
export abstract class TradeRepository {
  abstract accountsOf(userId: string): Promise<{ id: string; exchange: string }[]>;
  /** Keys built with `delistedKey`. */
  abstract delistedKeys(exchanges: string[]): Promise<Set<string>>;
  abstract count(criteria: TradeCriteria): Promise<number>;
  /** Oldest first, at most `limit`. */
  abstract find(criteria: TradeCriteria, limit: number): Promise<StoredTrade[]>;
  /** Current USD value of these assets across the accounts. */
  abstract positionValue(accountIds: string[], assets: string[]): Promise<number>;
  abstract spotTradesOf(accountIds: string[], asset: string): Promise<AssetTrade[]>;
}
