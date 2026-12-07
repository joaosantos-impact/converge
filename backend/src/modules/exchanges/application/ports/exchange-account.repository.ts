import type { ExchangeAccountSummary, StoredExchangeAccount } from '../../domain/exchange-account';

export type NewExchangeAccount = Pick<StoredExchangeAccount, 'userId' | 'name' | 'exchange' | 'apiKey' | 'apiSecret' | 'apiPassphrase'>;
export type ExchangeAccountChanges = Partial<Pick<StoredExchangeAccount, 'name' | 'isActive' | 'apiKey' | 'apiSecret' | 'apiPassphrase'>>;

export abstract class ExchangeAccountRepository {
  /** The user's accounts, newest first (at most 50). */
  abstract list(userId: string): Promise<ExchangeAccountSummary[]>;
  abstract find(userId: string, id: string): Promise<StoredExchangeAccount | null>;
  abstract create(account: NewExchangeAccount): Promise<StoredExchangeAccount>;
  abstract update(id: string, changes: ExchangeAccountChanges): Promise<StoredExchangeAccount>;
  abstract delete(id: string): Promise<void>;
}
