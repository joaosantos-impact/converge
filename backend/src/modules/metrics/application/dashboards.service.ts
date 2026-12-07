import { Injectable } from '@nestjs/common';
import { compactChart } from '../domain/chart-compaction';
import { cryptoRiskDashboard, cryptoRiskHistory, RiskDashboard, RiskHistory } from '../domain/crypto-risk-dashboard';
import { liquidityDashboard, LiquidityDashboard } from '../domain/liquidity-risk';
import { recessionDashboard, RecessionDashboard } from '../domain/recession-risk';
import { CATEGORY_MIN } from '../domain/risk-models';
import { MetricContextFactory } from './metric-context.factory';
import { ResultCache } from './ports/result-cache';

type Builder = () => Promise<unknown>;

/** Risk dashboards: crypto indicators, macro recession risk and macro liquidity risk. */
@Injectable()
export class DashboardsService {
  private readonly builders: Record<string, Builder> = {
    'dashboard:crypto-risk': () => this.cryptoRiskNow(),
    'dashboard:crypto-risk-history': () => this.cryptoRiskHistoryNow(),
    'dashboard:recession-risk': () => this.recessionNow(),
    'dashboard:liquidity-risk': () => this.liquidityNow(),
  };

  constructor(
    private readonly contexts: MetricContextFactory,
    private readonly cache: ResultCache,
  ) {}

  cryptoRisk(): Promise<RiskDashboard> {
    return this.cached('dashboard:crypto-risk');
  }

  /** Every crypto risk indicator's daily history, for the interactive charts. */
  cryptoRiskHistory(): Promise<RiskHistory> {
    return this.cached('dashboard:crypto-risk-history');
  }

  recessionRisk(): Promise<RecessionDashboard> {
    return this.cached('dashboard:recession-risk');
  }

  liquidityRisk(): Promise<LiquidityDashboard> {
    return this.cached('dashboard:liquidity-risk');
  }

  /** Recompute every dashboard into the cache. */
  async warm(): Promise<void> {
    for (const [key, build] of Object.entries(this.builders)) await this.cache.refresh(key, build);
  }

  private cached<T>(key: string): Promise<T> {
    return this.cache.get(key, this.builders[key]) as Promise<T>;
  }

  private async cryptoRiskNow(): Promise<RiskDashboard> {
    const dashboard = await cryptoRiskDashboard(await this.contexts.forAsset('btc'), CATEGORY_MIN);
    compactChart(dashboard.chart);
    return dashboard;
  }

  private async cryptoRiskHistoryNow(): Promise<RiskHistory> {
    return cryptoRiskHistory(await this.contexts.forAsset('btc'), CATEGORY_MIN);
  }

  private async recessionNow(): Promise<RecessionDashboard> {
    const dashboard = await recessionDashboard(await this.contexts.forAsset('btc'));
    compactChart(dashboard.chart);
    return dashboard;
  }

  private async liquidityNow(): Promise<LiquidityDashboard> {
    const dashboard = await liquidityDashboard(await this.contexts.forAsset('btc'));
    compactChart(dashboard.chart);
    return dashboard;
  }
}
