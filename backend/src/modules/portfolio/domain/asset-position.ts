import type { AccountBalance } from './holdings';
import { totalValue } from './holdings';

export interface AssetTradeTotals {
  totalBuyCost: number;
  totalSellRevenue: number;
  totalAmountBought: number;
  tradeCount: number;
}

export interface AssetPosition {
  asset: string;
  totalAmount: number;
  totalValue: number;
  totalBuyCost: number;
  totalSellRevenue: number;
  avgCost: number;
  pnl: number;
  pnlPercent: number;
  exchanges: string[];
  exchangeBreakdown: { exchange: string; amount: number; usdValue: number }[];
  tradeCount: number;
}

export function emptyPosition(asset: string): AssetPosition {
  return {
    asset, totalAmount: 0, totalValue: 0, totalBuyCost: 0, totalSellRevenue: 0, avgCost: 0, pnl: 0, pnlPercent: 0,
    exchanges: [], exchangeBreakdown: [], tradeCount: 0,
  };
}

/** P&L = sells + current value - buys; average cost = buys / amount bought. */
export function assetPosition(asset: string, balances: AccountBalance[], trades: AssetTradeTotals): AssetPosition {
  const value = totalValue(balances);
  const exchangeBreakdown = balances.map((b) => ({ exchange: b.exchange, amount: b.total, usdValue: b.usdValue }));
  const pnl = trades.totalSellRevenue + value - trades.totalBuyCost;
  const costBasis = trades.totalBuyCost > 0 ? trades.totalBuyCost : 1;
  return {
    asset,
    totalAmount: balances.reduce((sum, b) => sum + b.total, 0),
    totalValue: value,
    totalBuyCost: trades.totalBuyCost,
    totalSellRevenue: trades.totalSellRevenue,
    avgCost: trades.totalAmountBought > 0 ? trades.totalBuyCost / trades.totalAmountBought : 0,
    pnl,
    pnlPercent: (pnl / costBasis) * 100,
    exchanges: [...new Set(exchangeBreakdown.map((e) => e.exchange).filter(Boolean))],
    exchangeBreakdown,
    tradeCount: trades.tradeCount,
  };
}
