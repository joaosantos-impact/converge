import type { TradeView } from './trade';
import type { TradingStats } from './trading-stats';

export interface TradeFilters {
  side: string | null;
  exchange: string | null;
  marketType: string | null;
  page: number;
  limit: number;
}

export interface TradePage {
  trades: TradeView[];
  stats: TradingStats;
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  exchanges: string[];
  /** Trades in the database when more than the cap were loaded. */
  truncated?: number;
}

/** Side, exchange and market filters, then one page. Exchanges are listed from all trades. */
export function tradePage(all: TradeView[], stats: TradingStats, filters: TradeFilters, truncated?: number): TradePage {
  const exchanges = [...new Set(all.map((t) => t.exchange).filter(Boolean))];
  const matching = all.filter(
    (t) =>
      (!filters.side || t.side === filters.side) &&
      (!filters.exchange || t.exchange === filters.exchange) &&
      (!filters.marketType || t.marketType === filters.marketType),
  );
  const totalPages = Math.max(1, Math.ceil(matching.length / filters.limit));
  const page = Math.min(filters.page, totalPages);
  const offset = (page - 1) * filters.limit;
  const result: TradePage = {
    trades: matching.slice(offset, offset + filters.limit),
    stats,
    total: matching.length,
    page,
    limit: filters.limit,
    totalPages,
    exchanges,
  };
  if (truncated !== undefined) result.truncated = truncated;
  return result;
}

export function emptyTradePage(stats: TradingStats, page: number, limit: number): TradePage {
  return { trades: [], stats, total: 0, page, limit, totalPages: 0, exchanges: [] };
}
