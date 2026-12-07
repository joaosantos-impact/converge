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

/**
 * Every listed coin is scanned on the first sync and then once a week; in between only
 * coins held or already traded. A coin bought and sold between two syncs is picked up by
 * the next weekly scan, which starts where the previous one did.
 */
export const FULL_SCAN_EVERY_MS = 7 * 24 * 60 * 60 * 1000;
/** When the last full scan is unknown (store emptied), the weekly scan reaches this far back. */
const UNKNOWN_SCAN_LOOKBACK_MS = 30 * 24 * 60 * 60 * 1000;

export interface ScanPlan {
  /** Every listed coin, or only those held and traded. */
  full: boolean;
  since: number;
}

export function scanPlan(start: HistoryStart, lastFullScanAt: number | null, now = Date.now()): ScanPlan {
  if (start.firstSync) return { full: true, since: start.since };
  if (lastFullScanAt !== null && now - lastFullScanAt < FULL_SCAN_EVERY_MS) return { full: false, since: start.since };
  const from = lastFullScanAt ?? now - UNKNOWN_SCAN_LOOKBACK_MS;
  return { full: true, since: Math.min(start.since, from) };
}
