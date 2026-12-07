import type { StoredExchangeAccount } from '../../../exchanges/domain/exchange-account';
import type { FetchedTrade } from '../../../exchanges/application/ports/exchange-gateway';

export interface ValuedBalance {
  asset: string;
  free: number;
  locked: number;
  total: number;
  usdValue: number;
}

/** The account was deleted while it was being synced. */
export class AccountRemovedError extends Error {}

/** What a sync reads and writes for an account. Writes throw AccountRemovedError if the account is gone. */
export abstract class AccountSyncRepository {
  abstract exists(accountId: string): Promise<boolean>;
  abstract activeAccounts(userId: string): Promise<StoredExchangeAccount[]>;
  abstract usersWithActiveAccounts(): Promise<string[]>;
  /** Upsert these balances and delete the account's other assets. */
  abstract replaceBalances(accountId: string, balances: ValuedBalance[]): Promise<void>;
  abstract lastTradeAt(accountId: string): Promise<Date | null>;
  /** Base assets of the symbols already traded on the account. */
  abstract tradedAssets(accountId: string): Promise<string[]>;
  /** Insert new trades (known ones are left as they are). */
  abstract addTrades(accountId: string, trades: FetchedTrade[]): Promise<void>;
  abstract markDelisted(exchange: string, symbol: string, marketType: string): Promise<void>;
  /** Stamp the sync time, and the number of trades fetched when known. */
  abstract markSynced(accountId: string, tradeCount?: number): Promise<void>;
  /** USD value of all the user's balances. */
  abstract totalValue(userId: string): Promise<number>;
}
