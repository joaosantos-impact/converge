import { Injectable, Logger } from '@nestjs/common';
import { LruCache } from '../../../shared/cache/lru-cache';
import { averageCostPnl, RealisedPnl } from '../domain/average-cost-pnl';
import { DailyFlow, dailyFlows } from '../domain/daily-flows';
import { baseAsset, delistedKey, StoredTrade, TradeView } from '../domain/trade';
import { emptyTradePage, TradeFilters, tradePage, TradePage } from '../domain/trade-page';
import { cashFlows, emptyStats, tradingStats, TradingStats } from '../domain/trading-stats';
import { buildPriceMap, isUsdSpot } from '../domain/usd-valuation';
import { TradeCriteria, TradeRepository } from './ports/trade.repository';

export interface TradeListQuery extends TradeFilters {
  /** Last N days; 0 = all time. Ignored when `year` is set. */
  days: number;
  year: number | null;
  /** Base asset, e.g. "BTC". */
  asset: string | null;
}

export interface AssetTradeStats {
  totalBuyCost: number;
  totalSellRevenue: number;
  totalAmountBought: number;
  tradeCount: number;
}

interface TradeHistory {
  trades: TradeView[];
  stats: TradingStats;
  truncated?: number;
}

type Account = { id: string; exchange: string };

const HISTORY_TTL_MS = 2 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;
/** P&L needs the full history; a lower cap truncated recent trades. */
const MAX_TRADES = 100_000;

/** Trade history with average-cost P&L, and per-asset cash flows. */
@Injectable()
export class TradesService {
  private readonly log = new Logger(TradesService.name);
  /** Keyed without the page and the filters applied after loading (side, exchange). */
  private readonly histories = new LruCache<TradeHistory>(HISTORY_TTL_MS, 100);

  constructor(private readonly trades: TradeRepository) {}

  async list(userId: string, query: TradeListQuery): Promise<TradePage> {
    const accounts = await this.trades.accountsOf(userId);
    if (accounts.length === 0) return emptyTradePage(emptyStats(), query.page, query.limit);
    const history = await this.histories.get(historyKey(userId, query), () => this.loadHistory(accounts, query));
    return tradePage(history.trades, history.stats, query, history.truncated);
  }

  /** Cash flows of an asset's spot trades quoted in USD; `tradeCount` counts every spot trade. */
  async assetStats(userId: string, asset: string): Promise<AssetTradeStats> {
    const accounts = await this.trades.accountsOf(userId);
    if (accounts.length === 0) return { totalBuyCost: 0, totalSellRevenue: 0, totalAmountBought: 0, tradeCount: 0 };
    const all = await this.trades.spotTradesOf(accounts.map((a) => a.id), asset);
    const usd = all.filter((t) => isUsdSpot({ ...t, marketType: 'spot' }));
    const flows = cashFlows(usd, buildPriceMap(usd));
    return { totalBuyCost: flows.buyCost, totalSellRevenue: flows.sellRevenue, totalAmountBought: flows.amountBought, tradeCount: all.length };
  }

  /** Buys and sells per day since `since`, for marking them on the portfolio chart. */
  async dailyFlows(userId: string, since: Date): Promise<DailyFlow[]> {
    const accounts = await this.trades.accountsOf(userId);
    if (accounts.length === 0) return [];
    const trades = await this.trades.find({ accountIds: accounts.map((a) => a.id), since, marketType: 'spot' }, MAX_TRADES);
    return dailyFlows(trades);
  }

  private async loadHistory(accounts: Account[], query: TradeListQuery): Promise<TradeHistory> {
    const criteria = toCriteria(accounts, query);
    const [total, trades, delisted] = await Promise.all([
      this.trades.count(criteria),
      this.trades.find(criteria, MAX_TRADES),
      this.trades.delistedKeys([...new Set(accounts.map((a) => a.exchange.toLowerCase()))]),
    ]);
    const views = toViews(trades, accounts, delisted);
    const stats = await this.withCashTotals(tradingStats(views), trades, criteria.accountIds);
    if (total > trades.length) this.log.warn(`${total} trades stored but only ${trades.length} loaded (cap)`);
    return { trades: views.reverse(), stats, truncated: total > trades.length ? total : undefined };
  }

  /** P&L = sells + current value of the traded assets - buys (spot, USD-quoted). */
  private async withCashTotals(stats: TradingStats, trades: StoredTrade[], accountIds: string[]): Promise<TradingStats> {
    const usd = trades.filter(isUsdSpot);
    const flows = cashFlows(usd, buildPriceMap(usd));
    const assets = [...new Set(trades.map((t) => baseAsset(t.symbol)).filter((a): a is string => !!a))];
    const value = await this.trades.positionValue(accountIds, assets);
    stats.totalBuyCost = flows.buyCost;
    stats.totalSellRevenue = flows.sellRevenue;
    stats.totalPnl = flows.sellRevenue + value - flows.buyCost;
    stats.totalFees = flows.fees;
    return stats;
  }
}

function historyKey(userId: string, q: TradeListQuery): string {
  return `${userId}:${q.days}:${q.year ?? 'all'}:${q.asset || 'all'}:${q.marketType || 'all'}`;
}

function toCriteria(accounts: Account[], q: TradeListQuery): TradeCriteria {
  const criteria: TradeCriteria = { accountIds: accounts.map((a) => a.id), asset: q.asset, marketType: q.marketType };
  if (q.year != null) {
    criteria.since = new Date(Date.UTC(q.year, 0, 1));
    criteria.until = new Date(Date.UTC(q.year + 1, 0, 1));
  } else if (q.days > 0) {
    criteria.since = new Date(Date.now() - q.days * DAY_MS);
  }
  return criteria;
}

function toViews(trades: StoredTrade[], accounts: Account[], delisted: Set<string>): TradeView[] {
  const exchangeOf = new Map(accounts.map((a) => [a.id, a.exchange]));
  const usd = trades.filter(isUsdSpot);
  const pnl = averageCostPnl(trades, buildPriceMap(usd));
  return trades.map((t, i) => toView(t, pnl[i], exchangeOf.get(t.exchangeAccountId) ?? '', delisted));
}

function toView(t: StoredTrade, pnl: RealisedPnl, exchange: string, delisted: Set<string>): TradeView {
  return {
    id: t.id, symbol: t.symbol, side: t.side, type: t.type, marketType: t.marketType,
    price: t.price, amount: t.amount, cost: t.cost, fee: t.fee, feeCurrency: t.feeCurrency, timestamp: t.timestamp,
    exchange, ...pnl,
    isDelisted: delisted.has(delistedKey(exchange, t.symbol, t.marketType)),
  };
}
