import type { SourceId } from '../../domain/series';
import type { SourceConnector } from './source-connector';
import { alternativeConnector } from './alternative.connector';
import { appleConnector } from './apple.connector';
import { binanceFuturesConnector } from './binance-futures.connector';
import { blockchainConnector } from './blockchain.connector';
import { coinMetricsConnector } from './coinmetrics.connector';
import { defiLlamaConnector } from './defillama.connector';
import { deribitConnector } from './deribit.connector';
import { edgarConnector } from './edgar.connector';
import { bgeometricsConnector } from './bgeometrics.connector';
import { bisConnector } from './bis.connector';
import { fredConnector } from './fred.connector';
import { imfConnector } from './imf.connector';
import { shillerConnector } from './shiller.connector';
import { wikimediaConnector } from './wikimedia.connector';
import { yahooConnector } from './yahoo.connector';
import { zillowConnector } from './zillow.connector';

export const CONNECTORS: Record<SourceId, SourceConnector> = {
  coinmetrics: coinMetricsConnector,
  fred: fredConnector,
  yahoo: yahooConnector,
  shiller: shillerConnector,
  blockchain: blockchainConnector,
  alternative: alternativeConnector,
  defillama: defiLlamaConnector,
  wikimedia: wikimediaConnector,
  'binance-futures': binanceFuturesConnector,
  deribit: deribitConnector,
  imf: imfConnector,
  bis: bisConnector,
  zillow: zillowConnector,
  apple: appleConnector,
  edgar: edgarConnector,
  bgeometrics: bgeometricsConnector,
};
