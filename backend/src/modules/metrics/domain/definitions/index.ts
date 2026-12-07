import { breadthMetrics } from './breadth';
import { businessCycleMetric } from './business-cycles';
import { cryptoExtraMetrics } from './crypto-extras';
import { fundamentalsMetrics } from './fundamentals';
import { inflationContributionMetrics } from './inflation-contributions';
import { macroMetrics } from './macro';
import { maTaMetrics } from './moving-averages';
import { marketMetrics } from './market';
import { marketCapMetrics } from './market-cap';
import { onchainMetrics } from './onchain';
import { onchainAgeMetrics } from './onchain-age';
import { ethereumFeeMetrics } from './ethereum-fees';
import { politicsMetrics } from './politics';
import { politicsCongressMacroMetrics } from './politics-congress-macro';
import { politicsCycleMetrics } from './politics-cycles';
import { politicsRegimeMetrics } from './politics-regimes';
import { priceRiskMetrics } from './price-risk';
import { priceSignalMetrics } from './price-signals';
import { recessionHistoryMetrics } from './recession-history';
import { riskSectionMetrics } from './risk-section';
import { roiMetrics } from './roi';
import { roiComparisonMetrics } from './roi-comparisons';
import { sp500StatisticsMetrics } from './sp500-statistics';
import { stateMetrics } from './state-metrics';
import { tradfiRiskMetrics } from './tradfi-risk';
import type { MetricDef } from './types';
import { worldMetrics } from './world-metrics';
import { realYieldCurveMetric, yieldCurveMetric } from './yield-curve';

export const METRICS: MetricDef[] = [
  ...priceRiskMetrics,
  ...riskSectionMetrics,
  ...tradfiRiskMetrics,
  ...fundamentalsMetrics,
  ...roiMetrics,
  ...roiComparisonMetrics,
  ...marketCapMetrics,
  ...breadthMetrics,
  ...priceSignalMetrics,
  ...maTaMetrics,
  ...marketMetrics,
  ...onchainMetrics,
  ...onchainAgeMetrics,
  ...ethereumFeeMetrics,
  ...cryptoExtraMetrics,
  ...macroMetrics,
  yieldCurveMetric,
  realYieldCurveMetric,
  ...recessionHistoryMetrics,
  businessCycleMetric,
  ...inflationContributionMetrics,
  ...stateMetrics,
  ...worldMetrics,
  ...sp500StatisticsMetrics,
  ...politicsMetrics,
  ...politicsRegimeMetrics,
  ...politicsCycleMetrics,
  ...politicsCongressMacroMetrics,
];

export const METRICS_BY_SLUG = new Map(METRICS.map((m) => [m.slug, m]));
