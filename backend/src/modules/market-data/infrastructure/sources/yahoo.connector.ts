import { secToDay } from '../../domain/days';
import type { IngestJob, Point, SeriesData } from '../../domain/series';
import type { SourceConnector } from './source-connector';
import { getJson } from './http-client';

/**
 * Yahoo Finance chart API. Unofficial: no key, but it can change without
 * notice, so every Yahoo series should have a fallback source in the plan.
 */
export interface YahooParams {
  symbol: string; // e.g. "^GSPC"
  alias: string; // id-safe name, e.g. "gspc"
  title: string;
  unit?: string;
}

interface YahooChart {
  chart: {
    result?: {
      meta: { gmtoffset?: number };
      timestamp?: number[];
      indicators: { quote: { close: (number | null)[] }[]; adjclose?: { adjclose: (number | null)[] }[] };
    }[];
    error?: { description?: string } | null;
  };
}

/** Bars are stamped at the session open; shift by the exchange offset so the date is the local trading day. */
export function parseYahooChart(body: YahooChart): { close: Point[]; adjclose: Point[] } {
  const r = body.chart.result?.[0];
  if (!r) throw new Error(`Yahoo: ${body.chart.error?.description ?? 'no result'}`);
  const ts = r.timestamp ?? [];
  const offset = r.meta.gmtoffset ?? 0;
  const close = r.indicators.quote[0]?.close ?? [];
  const adj = r.indicators.adjclose?.[0]?.adjclose ?? [];
  const out = { close: [] as Point[], adjclose: [] as Point[] };
  ts.forEach((t, i) => {
    const day = secToDay(t + offset);
    if (close[i] != null) out.close.push([day, close[i] as number]);
    if (adj[i] != null) out.adjclose.push([day, adj[i] as number]);
  });
  return out;
}

export interface Split {
  day: number;
  /** New shares per old share (4 for a 4-for-1 split). */
  ratio: number;
}

type SplitEvents = Record<string, { date: number; numerator: number; denominator: number }>;

export function parseYahooSplits(body: { chart: { result?: { events?: { splits?: SplitEvents } }[] } }): Split[] {
  const events = Object.values(body.chart.result?.[0]?.events?.splits ?? {});
  return events.map((e) => ({ day: secToDay(e.date), ratio: e.numerator / e.denominator })).filter((s) => s.ratio > 0).sort((a, b) => a.day - b.day);
}

/** Every stock split of a symbol (Yahoo's split-adjusted closes already account for them). */
export async function fetchYahooSplits(symbol: string): Promise<Split[]> {
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?range=max&interval=3mo&events=split`;
  return parseYahooSplits(await getJson(url, { bucket: 'yahoo', minIntervalMs: 1000 }));
}

const FULL_HISTORY_FROM = Date.UTC(1900, 0, 1) / 1000;

export const yahooConnector: SourceConnector<YahooParams> = {
  source: 'yahoo',
  async fetch(job: IngestJob<YahooParams>, ctx): Promise<SeriesData[]> {
    const p = job.params;
    // Full fetch from 1900: Yahoo has the S&P 500 and the Dow from the 1920s (negative epoch seconds).
    const period1 = ctx.sinceDay !== undefined ? ctx.sinceDay * 86_400 : FULL_HISTORY_FROM;
    const period2 = (ctx.today + 1) * 86_400;
    const url =
      `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(p.symbol)}` +
      `?period1=${period1}&period2=${period2}&interval=1d&includeAdjustedClose=true&events=div%2Csplit`;
    const parsed = parseYahooChart(await getJson<YahooChart>(url, { bucket: 'yahoo', minIntervalMs: 1000 }));
    // Drop today's bar: it is intraday until the session closes.
    const closed = (pts: Point[]) => pts.filter(([d]) => d < ctx.today);
    return [
      { meta: { id: `yahoo.${p.alias}.close`, title: p.title, unit: p.unit, frequency: 'daily' }, points: closed(parsed.close) },
    ];
  },
};
