import { isoToDay } from '../../domain/days';
import type { IngestJob, Point, SeriesData } from '../../domain/series';
import type { SourceConnector } from './source-connector';
import { getJson } from './http-client';

/**
 * BGeometrics (bitcoin-data.com) on-chain metrics for BTC: SOPR, RHODL, CDD and others
 * that need UTXO ages, which no other free source gives. The free plan has no key but
 * serves only the last ~4 years and allows 10 requests an hour (15 a day), so each job
 * is one request, never retried on 429. Stored points are kept, so the history grows
 * past those 4 years as the daily ingest runs.
 */
export interface BGeometricsParams {
  /** Endpoint under /v1, e.g. "sopr". */
  endpoint: string;
  /** Field of each row that holds the value, e.g. "sopr". */
  field: string;
  /** Id suffix, e.g. "sopr" gives "bg.btc.sopr". */
  id: string;
  title: string;
  unit?: string;
}

type Row = { d?: string } & Record<string, unknown>;

export function parseBGeometrics(rows: Row[], field: string): Point[] {
  const out: Point[] = [];
  for (const r of rows) {
    const v = Number(r[field]);
    if (typeof r.d !== 'string' || r[field] === null || r[field] === undefined || !Number.isFinite(v)) continue;
    out.push([isoToDay(r.d.slice(0, 10)), v]);
  }
  return out;
}

export const bgeometricsConnector: SourceConnector<BGeometricsParams> = {
  source: 'bgeometrics',
  async fetch(job: IngestJob<BGeometricsParams>): Promise<SeriesData[]> {
    const p = job.params;
    const body = await getJson(`https://bitcoin-data.com/v1/${p.endpoint}`, { bucket: 'bgeometrics', minIntervalMs: 2000, timeoutMs: 60_000, retries: 0 });
    if (!Array.isArray(body)) throw new Error(`BGeometrics ${p.endpoint}: unexpected payload`);
    return [{ meta: { id: `bg.btc.${p.id}`, title: p.title, unit: p.unit, frequency: 'daily' }, points: parseBGeometrics(body, p.field) }];
  },
};
