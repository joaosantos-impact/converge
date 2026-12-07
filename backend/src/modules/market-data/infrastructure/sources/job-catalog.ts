import { Injectable } from '@nestjs/common';
import { JobCatalog } from '../../application/ports/job-catalog';
import type { IngestJob, SourceId } from '../../domain/series';
import type { CoinMetricsParams } from './coinmetrics.connector';
import type { FredParams } from './fred.connector';
import type { YahooParams } from './yahoo.connector';
import type { BlockchainParams } from './blockchain.connector';
import type { WikimediaParams } from './wikimedia.connector';
import type { BinanceFuturesParams } from './binance-futures.connector';
import type { DeribitParams } from './deribit.connector';
import type { ImfParams } from './imf.connector';
import type { AppleRankParams } from './apple.connector';
import type { EdgarParams } from './edgar.connector';
import type { BGeometricsParams } from './bgeometrics.connector';
import { FRED_SERIES } from './fred-series';
import { CM_MCAP_ASSETS, CM_PRICE_ASSETS } from '../../domain/assets';
import { STATE_SERIES, US_STATES } from '../../domain/us-states';
import { COMPANIES } from '../../domain/companies';

/**
 * Everything the platform ingests. Phase 2 covers the raw inputs for the
 * crypto metrics plus the macro/TradFi series the dashboards need first;
 * phases 3–4 extend this list (see docs/revamp/PLANO.md).
 */

const CM_ONCHAIN = [
  'PriceUSD', 'CapMrktCurUSD', 'CapMVRVCur', 'SplyCur', 'IssTotNtv', 'IssTotUSD', 'FeeTotNtv',
  'AdrActCnt', 'AdrBalCnt', 'TxCnt', 'TxTfrCnt', 'BlkCnt', 'SplyExNtv', 'FlowInExNtv', 'FlowOutExNtv',
];

const FRED: FredParams[] = Object.entries(FRED_SERIES).map(([seriesId, spec]) => {
  const [title, unit] = spec.split('|');
  return { seriesId, title, unit };
});

/** Unemployment rate, initial and continued claims and population for every state (state maps). */
const FRED_STATES: FredParams[] = US_STATES.flatMap((st) =>
  Object.entries(STATE_SERIES).map(([kind, spec]) => {
    const [title, unit] = spec.split('|');
    return { seriesId: `${st.code}${kind}`, title: `${title}, ${st.name}`, unit };
  }),
);

/** IMF World Economic Outlook indicators for the world maps. */
const IMF: ImfParams[] = [
  { indicator: 'NGDP_RPCH', title: 'Real GDP growth', unit: '%' },
  { indicator: 'NGDPD', title: 'GDP, current prices', unit: 'USD bn' },
  { indicator: 'NGDPDPC', title: 'GDP per capita, current prices', unit: 'USD' },
  { indicator: 'PCPIPCH', title: 'Inflation, average consumer prices', unit: '%' },
  { indicator: 'LUR', title: 'Unemployment rate', unit: '%' },
  { indicator: 'GGXWDG_NGDP', title: 'General government gross debt', unit: '% of GDP' },
];

const YAHOO: YahooParams[] = [
  { symbol: '^GSPC', alias: 'gspc', title: 'S&P 500', unit: 'points' },
  { symbol: '^NDX', alias: 'ndx', title: 'Nasdaq 100', unit: 'points' },
  { symbol: '^IXIC', alias: 'ixic', title: 'Nasdaq Composite', unit: 'points' },
  { symbol: '^DJI', alias: 'dji', title: 'Dow Jones Industrial Average', unit: 'points' },
  { symbol: '^RUT', alias: 'rut', title: 'Russell 2000', unit: 'points' },
  { symbol: 'DX-Y.NYB', alias: 'dxy', title: 'US Dollar Index (DXY)', unit: 'points' },
  { symbol: 'GC=F', alias: 'gold', title: 'Gold (front-month futures)', unit: 'USD/oz' },
  { symbol: 'SI=F', alias: 'silver', title: 'Silver (front-month futures)', unit: 'USD/oz' },
  { symbol: 'HG=F', alias: 'copper', title: 'Copper (front-month futures)', unit: 'USD/lb' },
  { symbol: '^VIX', alias: 'vix', title: 'CBOE VIX', unit: 'points' },
  { symbol: 'PL=F', alias: 'platinum', title: 'Platinum (front-month futures)', unit: 'USD/oz' },
  { symbol: 'CL=F', alias: 'oil', title: 'WTI crude oil (front-month futures)', unit: 'USD/bbl' },
  { symbol: 'TLT', alias: 'tlt', title: 'iShares 20+ Year Treasury Bond ETF', unit: 'USD' },
  // Large US stocks for the TradFi risk charts
  ...[
    ['AAPL', 'Apple'], ['MSFT', 'Microsoft'], ['NVDA', 'NVIDIA'], ['AMZN', 'Amazon'], ['GOOGL', 'Alphabet'],
    ['META', 'Meta Platforms'], ['TSLA', 'Tesla'], ['BRK-B', 'Berkshire Hathaway'], ['JPM', 'JPMorgan Chase'],
    ['MSTR', 'Strategy (MicroStrategy)'], ['COIN', 'Coinbase'],
  ].map(([symbol, title]) => ({ symbol, alias: symbol.toLowerCase().replace(/[^a-z0-9]/g, ''), title, unit: 'USD' })),
];

const BLOCKCHAIN: BlockchainParams[] = [
  { chart: 'estimated-transaction-volume-usd', id: 'txVolumeUsd', title: 'BTC estimated on-chain transfer volume', unit: 'USD' },
  { chart: 'miners-revenue', id: 'minersRevenueUsd', title: 'BTC miner revenue', unit: 'USD' },
  { chart: 'transaction-fees-usd', id: 'feesUsd', title: 'BTC transaction fees', unit: 'USD' },
  { chart: 'hash-rate', id: 'hashRate', title: 'BTC hash rate', unit: 'TH/s' },
  { chart: 'difficulty', id: 'difficulty', title: 'BTC mining difficulty' },
  { chart: 'n-transactions', id: 'txCount', title: 'BTC confirmed transactions' },
];

// One request each: the free BGeometrics plan allows 10 an hour and 15 a day.
const BGEOMETRICS: BGeometricsParams[] = [
  { endpoint: 'sopr', field: 'sopr', id: 'sopr', title: 'BTC SOPR (spent output profit ratio)', unit: 'ratio' },
  { endpoint: 'rhodl-ratio', field: 'rhodlRatio', id: 'rhodl', title: 'BTC RHODL ratio', unit: 'ratio' },
  { endpoint: 'supply-profit', field: 'supplyProfitBtc', id: 'supplyProfit', title: 'BTC supply in profit', unit: 'BTC' },
  { endpoint: 'cdd', field: 'cdd', id: 'cdd', title: 'BTC coin days destroyed', unit: 'coin-days' },
  { endpoint: 'terminal-price', field: 'terminalPrice', id: 'terminalPrice', title: 'BTC terminal price', unit: 'USD' },
  { endpoint: 'liveliness', field: 'liveliness', id: 'liveliness', title: 'BTC liveliness', unit: 'ratio' },
];

const WIKI: WikimediaParams[] = [
  { project: 'en.wikipedia', article: 'Bitcoin', id: 'bitcoin', title: 'Wikipedia page views: Bitcoin' },
  { project: 'en.wikipedia', article: 'Ethereum', id: 'ethereum', title: 'Wikipedia page views: Ethereum' },
  { project: 'en.wikipedia', article: 'Cryptocurrency', id: 'cryptocurrency', title: 'Wikipedia page views: Cryptocurrency' },
  { project: 'en.wikipedia', article: 'Blockchain', id: 'blockchain', title: 'Wikipedia page views: Blockchain' },
  { project: 'en.wikipedia', article: 'Non-fungible_token', id: 'nft', title: 'Wikipedia page views: Non-fungible token' },
  // Stocks and metals social risk
  { project: 'en.wikipedia', article: 'Stock_market', id: 'stock-market', title: 'Wikipedia page views: Stock market' },
  { project: 'en.wikipedia', article: 'S&P_500', id: 'sp500', title: 'Wikipedia page views: S&P 500' },
  { project: 'en.wikipedia', article: 'Day_trading', id: 'day-trading', title: 'Wikipedia page views: Day trading' },
  { project: 'en.wikipedia', article: 'Gold_as_an_investment', id: 'gold-investment', title: 'Wikipedia page views: Gold as an investment' },
  { project: 'en.wikipedia', article: 'Silver_as_an_investment', id: 'silver-investment', title: 'Wikipedia page views: Silver as an investment' },
  { project: 'en.wikipedia', article: 'Precious_metal', id: 'precious-metal', title: 'Wikipedia page views: Precious metal' },
];

function job<P>(key: string, source: SourceId, params: P, refetchDays?: number): IngestJob {
  return { key, source, params: params as Record<string, unknown>, refetchDays };
}

export const INGEST_JOBS: IngestJob[] = [
  job<CoinMetricsParams>('cm.onchain.btc', 'coinmetrics', { assets: ['btc'], metrics: [...CM_ONCHAIN, 'HashRate'] }, 3),
  job<CoinMetricsParams>('cm.onchain.eth', 'coinmetrics', { assets: ['eth'], metrics: CM_ONCHAIN }, 3),
  job<CoinMetricsParams>('cm.prices', 'coinmetrics', {
    assets: CM_PRICE_ASSETS.filter((a) => a !== 'btc' && a !== 'eth'), // btc/eth prices come with the on-chain jobs
    metrics: ['PriceUSD'],
  }, 3),
  job<CoinMetricsParams>('cm.mcap', 'coinmetrics', {
    assets: CM_MCAP_ASSETS.filter((a) => a !== 'btc' && a !== 'eth'), // already in the on-chain jobs
    metrics: ['CapMrktCurUSD'],
  }, 3),

  // Monthly/quarterly data is revised for months; weekly/daily much less.
  // Macro data is revised for months (GDP for years), and a FRED series is small: refetch ~2 years.
  ...FRED.map((p) => job<FredParams>(`fred.${p.seriesId}`, 'fred', p, 800)),
  ...FRED_STATES.map((p) => job<FredParams>(`fred.${p.seriesId}`, 'fred', p, 400)),
  ...IMF.map((p) => job<ImfParams>(`imf.${p.indicator}`, 'imf', p)),
  job('bis.policy', 'bis', {}),
  job('zillow.zhvi', 'zillow', {}),
  ...YAHOO.map((p) => job<YahooParams>(`yahoo.${p.alias}`, 'yahoo', p, 7)),
  job('shiller', 'shiller', {}, 400),
  // Company facts come whole on every fetch (each filing can restate earlier periods).
  ...COMPANIES.map((c) => job<EdgarParams>(`edgar.${c.alias}`, 'edgar', c)),
  ...BLOCKCHAIN.map((p) => job<BlockchainParams>(`bc.${p.id}`, 'blockchain', p)),
  job('alt.fng', 'alternative', {}),
  ...BGEOMETRICS.map((p) => job<BGeometricsParams>(`bg.${p.id}`, 'bgeometrics', p)),
  job('llama.stablecoins', 'defillama', {}),
  ...WIKI.map((p) => job<WikimediaParams>(`wiki.${p.id}`, 'wikimedia', p, 3)),
  ...['BTCUSDT', 'ETHUSDT', 'SOLUSDT'].map((symbol) =>
    job<BinanceFuturesParams>(`bnf.${symbol.toLowerCase()}`, 'binance-futures', { symbol }),
  ),
  job<AppleRankParams>('apple.overall', 'apple', { chart: 'overall' }),
  job<AppleRankParams>('apple.finance', 'apple', { chart: 'finance', genre: 6015 }),
  ...(['BTC', 'ETH'] as const).map((currency) => job<DeribitParams>(`deribit.${currency.toLowerCase()}`, 'deribit', { currency })),
];

const JOBS_BY_KEY = new Map(INGEST_JOBS.map((j) => [j.key, j]));

/** JobCatalog over the static list above. */
@Injectable()
export class StaticJobCatalog extends JobCatalog {
  all(): IngestJob[] {
    return INGEST_JOBS;
  }

  find(key: string): IngestJob | undefined {
    return JOBS_BY_KEY.get(key);
  }
}
