import { feeInUsd } from './usd-valuation';

export interface TradingStats {
  totalTrades: number;
  totalVolume: number;
  totalFees: number;
  totalBuyCost: number;
  totalSellRevenue: number;
  totalPnl: number;
  winRate: number;
  profitableTrades: number;
  losingTrades: number;
  bestTrade: number;
  worstTrade: number;
  averageProfit: number;
}

export interface CashFlows {
  buyCost: number;
  sellRevenue: number;
  fees: number;
  amountBought: number;
}

export function emptyStats(): TradingStats {
  return {
    totalTrades: 0, totalVolume: 0, totalFees: 0, totalBuyCost: 0, totalSellRevenue: 0, totalPnl: 0,
    winRate: 0, profitableTrades: 0, losingTrades: 0, bestTrade: 0, worstTrade: 0, averageProfit: 0,
  };
}

/** Volume, fees and the win/loss record of the sells with a P&L. Cash totals are filled in by the caller. */
export function tradingStats(trades: { cost: number; fee: number; pnl: number | null }[]): TradingStats {
  if (trades.length === 0) return emptyStats();
  const stats = emptyStats();
  let realised = 0;
  let best = -Infinity;
  let worst = Infinity;
  for (const t of trades) {
    stats.totalVolume += t.cost;
    stats.totalFees += t.fee;
    if (t.pnl === null) continue;
    if (t.pnl > 0) stats.profitableTrades++;
    else stats.losingTrades++;
    realised += t.pnl;
    best = Math.max(best, t.pnl);
    worst = Math.min(worst, t.pnl);
  }
  const sells = stats.profitableTrades + stats.losingTrades;
  stats.totalTrades = trades.length;
  stats.winRate = sells > 0 ? (stats.profitableTrades / sells) * 100 : 0;
  stats.bestTrade = best === -Infinity ? 0 : best;
  stats.worstTrade = worst === Infinity ? 0 : worst;
  stats.averageProfit = sells > 0 ? realised / sells : 0;
  return stats;
}

/** Money in and out (fees in USD): buys cost price + fee, sells return price - fee. */
export function cashFlows(
  trades: { symbol: string; side: string; price: number; amount: number; cost: number; fee: number | null; feeCurrency: string | null }[],
  prices: Map<string, number>,
): CashFlows {
  const flows: CashFlows = { buyCost: 0, sellRevenue: 0, fees: 0, amountBought: 0 };
  for (const t of trades) {
    const fee = feeInUsd(t, prices);
    flows.fees += fee;
    if (t.side === 'buy') {
      flows.buyCost += t.cost + fee;
      flows.amountBought += t.amount;
    } else {
      flows.sellRevenue += t.cost - fee;
    }
  }
  return flows;
}
