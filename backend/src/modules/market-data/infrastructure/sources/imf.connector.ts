import { isoToDay } from '../../domain/days';
import type { IngestJob, Point, SeriesData } from '../../domain/series';
import type { SourceConnector } from './source-connector';
import { getJson } from './http-client';

/**
 * IMF DataMapper (World Economic Outlook): one annual value per country and year,
 * IMF estimates for the current year included. Future-year projections are dropped.
 * https://www.imf.org/external/datamapper/api/help
 */
export interface ImfParams {
  indicator: string;
  title: string;
  unit?: string;
}

type ImfBody = { values?: Record<string, Record<string, Record<string, number | null>>> };

/** Countries (ISO3) plus the world aggregate; regional groups have other codes. */
const AREA_RE = /^([A-Z]{3}|WEOWORLD)$/;

export function parseImfValues(body: ImfBody, indicator: string, lastYear: number): Map<string, Point[]> {
  const out = new Map<string, Point[]>();
  for (const [area, byYear] of Object.entries(body.values?.[indicator] ?? {})) {
    if (!AREA_RE.test(area)) continue;
    const points: Point[] = [];
    for (const [year, v] of Object.entries(byYear)) {
      if (Number(year) <= lastYear && typeof v === 'number' && Number.isFinite(v)) points.push([isoToDay(`${year}-01-01`), v]);
    }
    if (points.length) out.set(area, points);
  }
  return out;
}

export const imfConnector: SourceConnector<ImfParams> = {
  source: 'imf',
  async fetch(job: IngestJob<ImfParams>, ctx): Promise<SeriesData[]> {
    const { indicator, title, unit } = job.params;
    const body = await getJson<ImfBody>(`https://www.imf.org/external/datamapper/api/v1/${indicator}`, { bucket: 'imf', minIntervalMs: 1000, timeoutMs: 60_000 });
    const lastYear = new Date(ctx.today * 86_400_000).getUTCFullYear();
    return [...parseImfValues(body, indicator, lastYear)].map(([area, points]) => ({
      meta: { id: `imf.${indicator}.${area}`, title: `${title} (${area})`, unit, frequency: 'annual' as const },
      points,
    }));
  },
};
