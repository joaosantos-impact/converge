const YEAR_MS = 365 * 24 * 60 * 60 * 1000;
/** When the exchange is not listed below. */
const DEFAULT_YEARS_BACK = 8;

/** Launch dates: a first sync fetches the whole history from there. */
const EXCHANGE_LAUNCH_MS: Record<string, number> = {
  binance: Date.UTC(2017, 6, 14),
  bybit: Date.UTC(2018, 2, 11),
  kraken: Date.UTC(2011, 6, 28),
  okx: Date.UTC(2017, 0, 1),
  kucoin: Date.UTC(2017, 8, 15),
  mexc: Date.UTC(2018, 3, 1),
  coinbase: Date.UTC(2012, 5, 1),
};

export interface HistoryStart {
  since: number;
  firstSync: boolean;
  /** Where a first sync's start came from, for the logs. */
  source: 'last trade' | 'founding' | 'fallback';
}

/** Incremental after the last stored trade; a first sync goes back to the exchange's launch. */
export function historyStart(exchange: string, lastTradeAt: Date | null, now = Date.now()): HistoryStart {
  if (lastTradeAt) return { since: lastTradeAt.getTime() + 1, firstSync: false, source: 'last trade' };
  const launch = EXCHANGE_LAUNCH_MS[(exchange || '').toLowerCase()];
  return launch != null
    ? { since: launch, firstSync: true, source: 'founding' }
    : { since: now - DEFAULT_YEARS_BACK * YEAR_MS, firstSync: true, source: 'fallback' };
}

/** When the exchange's markets cannot be read, so the first sync still covers the common coins. */
export const FALLBACK_BASE_ASSETS = [
  'BTC', 'ETH', 'BNB', 'SOL', 'XRP', 'ADA', 'DOGE', 'AVAX', 'DOT', 'MATIC',
  'LINK', 'UNI', 'ATOM', 'LTC', 'ETC', 'XLM', 'ALGO', 'FIL', 'VET', 'ICP',
  'NEAR', 'APT', 'ARB', 'OP', 'INJ', 'SUI', 'SEI', 'TIA', 'IMX', 'STX',
];
