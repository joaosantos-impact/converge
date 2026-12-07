import type { MetricOutput } from '../chart-spec';
import type { TS } from '../math/time-series';

export interface MetricContext {
  asset: string;
  /** Raw stored series by id (empty if missing). */
  series(id: string): Promise<TS>;
  /** Daily USD price of an asset: Coin Metrics for crypto, Yahoo closes (filled daily) for TradFi. */
  price(asset: string): Promise<TS>;
}

/** Which assets a metric can be shown for; `altcoin` is every crypto but BTC (for metrics priced in BTC). */
export type AssetScope = 'btc' | 'btc-eth' | 'crypto' | 'altcoin' | 'tradfi' | 'crypto-tradfi' | 'stock' | 'us-state' | 'none';

export interface MetricDef {
  /** Same slug as the ITC chart it corresponds to (docs/revamp/catalogo-metricas.tsv). */
  slug: string;
  title: string;
  category: string;
  subcategory: string;
  /** Plain-language explanation shown above the chart (PT-PT). */
  description: string;
  assets: AssetScope;
  compute(ctx: MetricContext): Promise<MetricOutput>;
}
