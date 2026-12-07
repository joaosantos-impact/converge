export type MarketType = 'spot' | 'future';

/** A trade as stored after a sync. */
export interface StoredTrade {
  id: string;
  exchangeAccountId: string;
  symbol: string;
  side: string;
  type: string;
  marketType: string;
  price: number;
  amount: number;
  cost: number;
  fee: number;
  feeCurrency: string;
  timestamp: Date;
}

/** A trade as listed, with its realised P&L. */
export interface TradeView {
  id: string;
  symbol: string;
  side: string;
  type: string;
  marketType: string;
  price: number;
  amount: number;
  cost: number;
  fee: number;
  feeCurrency: string;
  timestamp: Date;
  exchange: string;
  pnl: number | null;
  pnlPercent: number | null;
  costBasis: number | null;
  isDelisted: boolean;
}

/** "BTC/USDT:USDT" -> "BTC". */
export function baseAsset(symbol: string): string | undefined {
  return symbol.split('/')[0]?.split(':')[0]?.trim() || undefined;
}

export function delistedKey(exchange: string, symbol: string, marketType: string): string {
  return `${exchange.toLowerCase()}:${symbol}:${marketType}`;
}
