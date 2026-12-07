import { Injectable } from '@nestjs/common';
import { TradesService } from '../../trades/application/trades.service';
import { assetPosition, AssetPosition, emptyPosition } from '../domain/asset-position';
import { HistoryRange, rangeStart } from '../domain/history-range';
import { aggregateHoldings, changeSince, exchangeShares, ExchangeShare, Holding, totalValue, withoutDust } from '../domain/holdings';
import { downsample, ValuePoint } from '../domain/lttb';
import { paginate, Pagination } from '../domain/pagination';
import { PortfolioRepository } from './ports/portfolio.repository';

export interface PortfolioOverview {
  totalValue: number;
  totalUsdValue: number;
  change24h: number;
  totalPnl: number;
  totalPnlPercent: number;
  balances: Holding[];
  exchanges: ExchangeShare[];
  pagination: Pagination;
}

export interface OverviewQuery {
  page: number;
  perPage: number;
  /** Lower-case substring of the asset. */
  search: string;
}

const DAY_MS = 24 * 60 * 60 * 1000;
const MAX_HISTORY_POINTS = 200;

/** The user's holdings, their history and per-asset P&L. */
@Injectable()
export class PortfolioService {
  constructor(
    private readonly portfolio: PortfolioRepository,
    private readonly trades: TradesService,
  ) {}

  async overview(userId: string, query: OverviewQuery): Promise<PortfolioOverview> {
    const all = await this.portfolio.balances(userId);
    if (!all) return emptyOverview(query.perPage);
    const balances = withoutDust(all);
    const value = totalValue(balances);
    const holdings = aggregateHoldings(balances).filter((h) => !query.search || h.asset.toLowerCase().includes(query.search));
    const { items, pagination } = paginate(holdings, query.page, query.perPage);
    const { change, percent } = changeSince(value, await this.portfolio.valueAt(userId, new Date(Date.now() - DAY_MS)));
    return {
      totalValue: value,
      totalUsdValue: value,
      change24h: change,
      totalPnl: change,
      totalPnlPercent: percent,
      balances: items,
      exchanges: exchangeShares(balances),
      pagination,
    };
  }

  async asset(userId: string, asset: string): Promise<AssetPosition> {
    const [balances, trades] = await Promise.all([this.portfolio.balances(userId, asset), this.trades.assetStats(userId, asset)]);
    return balances ? assetPosition(asset, balances, trades) : emptyPosition(asset);
  }

  async history(userId: string, range: HistoryRange): Promise<ValuePoint[]> {
    const snapshots = await this.portfolio.snapshotsSince(userId, rangeStart(range));
    const points = snapshots.map((s) => ({ timestamp: s.timestamp.toISOString(), value: s.totalUsdValue }));
    return downsample(points, MAX_HISTORY_POINTS);
  }
}

function emptyOverview(perPage: number): PortfolioOverview {
  return {
    totalValue: 0, totalUsdValue: 0, change24h: 0, totalPnl: 0, totalPnlPercent: 0, balances: [], exchanges: [],
    pagination: { page: 1, perPage, total: 0, totalPages: 0 },
  };
}
