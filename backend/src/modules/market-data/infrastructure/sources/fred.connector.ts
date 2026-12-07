import { dayToIso, isoToDay } from '../../domain/days';
import type { Frequency, IngestJob, Point, SeriesData } from '../../domain/series';
import type { SourceConnector } from './source-connector';
import { getJson, getText } from './http-client';

/**
 * FRED (St. Louis Fed). With FRED_API_KEY we use the JSON API (120 requests/min);
 * without it, the public CSV download behind the "Download" button on each
 * series page (fredgraph.csv), which needs no key.
 * https://fred.stlouisfed.org/docs/api/fred/series_observations.html
 */
export interface FredParams {
  seriesId: string;
  title: string;
  unit?: string;
  /** Inferred from the observations when omitted. */
  frequency?: Frequency;
}

export function parseFredObservations(body: { observations?: { date: string; value: string }[] }): Point[] {
  const out: Point[] = [];
  for (const o of body.observations ?? []) {
    if (o.value === '.' || o.value === '') continue; // FRED marks missing values with "."
    const v = Number(o.value);
    if (Number.isFinite(v)) out.push([isoToDay(o.date), v]);
  }
  return out;
}

/** fredgraph.csv: header "observation_date,ID" (older: "DATE,ID"), then "YYYY-MM-DD,value". */
export function parseFredCsv(csv: string): Point[] {
  const out: Point[] = [];
  const lines = csv.split(/\r?\n/);
  for (let i = 1; i < lines.length; i++) {
    const [date, raw] = lines[i].split(',');
    if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date) || raw === undefined || raw === '' || raw === '.') continue;
    const v = Number(raw);
    if (Number.isFinite(v)) out.push([isoToDay(date), v]);
  }
  return out;
}

/** Frequency from the median gap between observations. */
export function inferFrequency(points: Point[]): Frequency {
  if (points.length < 3) return 'daily';
  const gaps: number[] = [];
  for (let i = Math.max(1, points.length - 60); i < points.length; i++) gaps.push(points[i][0] - points[i - 1][0]);
  gaps.sort((a, b) => a - b);
  const g = gaps[Math.floor(gaps.length / 2)];
  if (g <= 4) return 'daily';
  if (g <= 10) return 'weekly';
  if (g <= 40) return 'monthly';
  if (g <= 120) return 'quarterly';
  return 'annual';
}

export const fredConnector: SourceConnector<FredParams> = {
  source: 'fred',
  async fetch(job: IngestJob<FredParams>, ctx): Promise<SeriesData[]> {
    const p = job.params;
    let points: Point[];
    const key = ctx.env.FRED_API_KEY;
    if (key) {
      const qs = new URLSearchParams({ series_id: p.seriesId, api_key: key, file_type: 'json' });
      if (ctx.sinceDay !== undefined) qs.set('observation_start', dayToIso(ctx.sinceDay));
      points = parseFredObservations(await getJson(`https://api.stlouisfed.org/fred/series/observations?${qs}`, { bucket: 'fred', minIntervalMs: 550 }));
    } else {
      const qs = new URLSearchParams({ id: p.seriesId });
      if (ctx.sinceDay !== undefined) qs.set('cosd', dayToIso(ctx.sinceDay));
      points = parseFredCsv(await getText(`https://fred.stlouisfed.org/graph/fredgraph.csv?${qs}`, { bucket: 'fred', minIntervalMs: 700 }));
    }
    return [{ meta: { id: `fred.${p.seriesId}`, title: p.title, unit: p.unit, frequency: p.frequency ?? inferFrequency(points) }, points }];
  },
};
