import { dayToIso, isoToDay } from '../../domain/days';
import type { IngestJob, Point, SeriesData, SeriesMeta } from '../../domain/series';
import type { SourceConnector } from './source-connector';
import { getJson } from './http-client';

/**
 * Coin Metrics Community API (free, no key). ~10 requests / 6 s per IP.
 * https://docs.coinmetrics.io/api/v4
 */
const BASE = 'https://community-api.coinmetrics.io/v4';
const OPTS = { bucket: 'coinmetrics', minIntervalMs: 700, timeoutMs: 60_000 };

export interface CoinMetricsParams {
  assets: string[];
  metrics: string[];
}

/** Human titles/units for the community metrics we use. */
export const CM_METRICS: Record<string, { title: string; unit?: string }> = {
  PriceUSD: { title: 'Price', unit: 'USD' },
  CapMrktCurUSD: { title: 'Market cap', unit: 'USD' },
  CapMVRVCur: { title: 'MVRV ratio' },
  SplyCur: { title: 'Current supply', unit: 'native' },
  IssTotNtv: { title: 'Issuance', unit: 'native' },
  IssTotUSD: { title: 'Issuance', unit: 'USD' },
  FeeTotNtv: { title: 'Total fees', unit: 'native' },
  HashRate: { title: 'Hash rate', unit: 'TH/s' },
  AdrActCnt: { title: 'Active addresses' },
  AdrBalCnt: { title: 'Addresses with balance' },
  TxCnt: { title: 'Transactions' },
  TxTfrCnt: { title: 'Transfers' },
  BlkCnt: { title: 'Blocks' },
  SplyExNtv: { title: 'Supply on exchanges', unit: 'native' },
  FlowInExNtv: { title: 'Exchange inflow', unit: 'native' },
  FlowOutExNtv: { title: 'Exchange outflow', unit: 'native' },
};

export function cmSeriesMeta(asset: string, metric: string): SeriesMeta {
  const m = CM_METRICS[metric] ?? { title: metric };
  return { id: `cm.${asset}.${metric}`, title: `${asset.toUpperCase()} ${m.title}`, unit: m.unit, frequency: 'daily' };
}

interface CmRow {
  asset: string;
  time: string;
  [metric: string]: string | null | undefined;
}

/** Parse rows of /timeseries/asset-metrics into points keyed by series id. */
export function parseCoinMetricsRows(rows: CmRow[], metrics: string[], into = new Map<string, Point[]>()) {
  for (const row of rows) {
    const day = isoToDay(row.time);
    for (const metric of metrics) {
      const raw = row[metric];
      if (raw === null || raw === undefined || raw === '') continue;
      const v = Number(raw);
      if (!Number.isFinite(v)) continue;
      const id = `cm.${row.asset}.${metric}`;
      let arr = into.get(id);
      if (!arr) into.set(id, (arr = []));
      arr.push([day, v]);
    }
  }
  return into;
}

type CmPage = { data?: CmRow[]; next_page_url?: string; error?: { message?: string } };

function firstPageUrl({ assets, metrics }: CoinMetricsParams, sinceDay?: number): string {
  const qs = new URLSearchParams({
    assets: assets.join(','),
    metrics: metrics.join(','),
    frequency: '1d',
    page_size: '10000',
    ignore_unsupported_errors: 'true',
    ignore_forbidden_errors: 'true',
  });
  if (sinceDay !== undefined) qs.set('start_time', dayToIso(sinceDay));
  return `${BASE}/timeseries/asset-metrics?${qs}`;
}

/** Follow `next_page_url` until the end, collecting points by series id. */
async function fetchAllPages(url: string, metrics: string[]): Promise<Map<string, Point[]>> {
  const byId = new Map<string, Point[]>();
  let next: string | undefined = url;
  for (let pages = 0; next; pages++) {
    if (pages >= 500) throw new Error('Coin Metrics: too many pages');
    const body: CmPage = await getJson(next, OPTS);
    if (body.error) throw new Error(`Coin Metrics: ${body.error.message ?? 'error'}`);
    parseCoinMetricsRows(body.data ?? [], metrics, byId);
    next = body.next_page_url;
  }
  return byId;
}

function toSeries({ assets, metrics }: CoinMetricsParams, byId: Map<string, Point[]>): SeriesData[] {
  const out: SeriesData[] = [];
  for (const asset of assets) {
    for (const metric of metrics) {
      const meta = cmSeriesMeta(asset, metric);
      const points = byId.get(meta.id);
      if (points?.length) out.push({ meta, points });
    }
  }
  return out;
}

export const coinMetricsConnector: SourceConnector<CoinMetricsParams> = {
  source: 'coinmetrics',
  async fetch(job: IngestJob<CoinMetricsParams>, ctx): Promise<SeriesData[]> {
    const byId = await fetchAllPages(firstPageUrl(job.params, ctx.sinceDay), job.params.metrics);
    return toSeries(job.params, byId);
  },
};
