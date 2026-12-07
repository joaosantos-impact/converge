import type { StoredTrade } from './trade';
import { feeInUsd, isUsdSpot } from './usd-valuation';

export interface RealisedPnl {
  pnl: number | null;
  pnlPercent: number | null;
  costBasis: number | null;
}

interface Position {
  amount: number;
  totalCost: number;
  avgPrice: number;
}

const NO_PNL: RealisedPnl = { pnl: null, pnlPercent: null, costBasis: null };

/**
 * Realised P&L of each sell at average cost, walking the trades in time
 * order. Only spot trades quoted in USD count; the rest get no P&L.
 */
export function averageCostPnl(trades: StoredTrade[], prices: Map<string, number>): RealisedPnl[] {
  const positions = new Map<string, Position>();
  return trades.map((trade) => {
    if (!isUsdSpot(trade)) return NO_PNL;
    const position = positions.get(trade.symbol) ?? { amount: 0, totalCost: 0, avgPrice: 0 };
    positions.set(trade.symbol, position);
    const fee = feeInUsd(trade, prices);
    if (trade.side === 'buy') {
      buy(position, trade.cost + fee, trade.amount);
      return NO_PNL;
    }
    return trade.side === 'sell' && position.amount > 0 ? sell(position, trade, fee) : NO_PNL;
  });
}

function buy(position: Position, cost: number, amount: number) {
  position.totalCost += cost;
  position.amount += amount;
  position.avgPrice = position.amount > 0 ? position.totalCost / position.amount : 0;
}

function sell(position: Position, trade: StoredTrade, fee: number): RealisedPnl {
  const costBasis = position.avgPrice * trade.amount;
  const pnl = trade.cost - fee - costBasis;
  const pnlPercent = costBasis > 0 ? (pnl / costBasis) * 100 : 0;
  position.amount -= trade.amount;
  if (position.amount > 0) {
    position.totalCost = position.avgPrice * position.amount;
  } else {
    position.totalCost = 0;
    position.avgPrice = 0;
  }
  return { pnl, pnlPercent, costBasis };
}
