/** API credentials in plain text (only in memory, never stored like this). */
export interface ExchangeCredentials {
  exchange: string;
  apiKey: string;
  apiSecret: string;
  apiPassphrase?: string | null;
}

/** An account as stored: credentials encrypted. */
export interface StoredExchangeAccount {
  id: string;
  userId: string;
  name: string;
  exchange: string;
  apiKey: string;
  apiSecret: string;
  apiPassphrase: string | null;
  isActive: boolean;
  lastSyncAt: Date | null;
  lastSyncTradeCount: number;
  createdAt: Date;
  updatedAt: Date;
}

export type ExchangeAccountSummary = Omit<StoredExchangeAccount, 'userId' | 'apiSecret' | 'apiPassphrase'>;
