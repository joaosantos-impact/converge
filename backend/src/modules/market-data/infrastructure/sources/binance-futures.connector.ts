import { msToDay } from '../../domain/days';
import type { IngestJob, Point, SeriesData } from '../../domain/series';
import type { SourceConnector } from './source-connector';
import { getJson } from './http-client';

/**
 * Binance USDⓈ-M futures positioning. The API only keeps ~30 days, so these
 * series only have history from the day we start collecting.
 */
export interface BinanceFuturesParams {
  symbol: string; // "BTCUSDT"
}

const OPTS = { bucket: 'binance-futures', minIntervalMs: 300 };

export function parseOpenInterest(rows: { sumOpenInterest: string; sumOpenInterestValue: string; timestamp: number }[]) {
  const oi: Point[] = [];
  const oiUsd: Point[] = [];
  for (const r of rows) {
    const d = msToDay(r.timestamp);
    oi.push([d, Number(r.sumOpenInterest)]);
    oiUsd.push([d, Number(r.sumOpenInterestValue)]);
  }
  return { oi, oiUsd };
}

export function parseLongShort(rows: { longShortRatio: string; longAccount: string; timestamp: number }[]) {
  const ratio: Point[] = [];
  const longPct: Point[] = [];
  for (const r of rows) {
    const d = msToDay(r.timestamp);
    ratio.push([d, Number(r.longShortRatio)]);
    longPct.push([d, Number(r.longAccount) * 100]);
  }
  return { ratio, longPct };
}

export const binanceFuturesConnector: SourceConnector<BinanceFuturesParams> = {
  source: 'binance-futures',
  async fetch(job: IngestJob<BinanceFuturesParams>, ctx): Promise<SeriesData[]> {
    const s = job.params.symbol;
    const base = 'https://fapi.binance.com/futures/data';
    const q = `symbol=${s}&period=1d&limit=30`;
    const [oiRows, lsRows, topRows] = await Promise.all([
      getJson(`${base}/openInterestHist?${q}`, OPTS),
      getJson(`${base}/globalLongShortAccountRatio?${q}`, OPTS),
      getJson(`${base}/topLongShortPositionRatio?${q}`, OPTS),
    ]);
    // Each row is stamped at the start of its day but reflects the state at that time;
    // keep only completed days so values don't change after being stored.
    const done = (pts: Point[]) => pts.filter(([d]) => d < ctx.today);
    const { oi, oiUsd } = parseOpenInterest(oiRows);
    const ls = parseLongShort(lsRows);
    const top = parseLongShort(topRows);
    const id = `bnf.${s.toLowerCase()}`;
    const asset = s.replace(/USDT$/, '');
    return [
      { meta: { id: `${id}.oi`, title: `${asset} futures open interest (Binance)`, unit: asset, frequency: 'daily' }, points: done(oi) },
      { meta: { id: `${id}.oiUsd`, title: `${asset} futures open interest (Binance)`, unit: 'USD', frequency: 'daily' }, points: done(oiUsd) },
      { meta: { id: `${id}.lsRatio`, title: `${asset} long/short account ratio (Binance)`, frequency: 'daily' }, points: done(ls.ratio) },
      { meta: { id: `${id}.longPct`, title: `${asset} accounts long (Binance)`, unit: '%', frequency: 'daily' }, points: done(ls.longPct) },
      { meta: { id: `${id}.topLsRatio`, title: `${asset} top-trader long/short position ratio (Binance)`, frequency: 'daily' }, points: done(top.ratio) },
    ];
  },
};
