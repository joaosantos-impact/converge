import { dayToIso, isoToDay } from '../../domain/days';
import type { IngestJob, Point, SeriesData } from '../../domain/series';
import type { SourceConnector } from './source-connector';
import { getJson } from './http-client';

/** Wikimedia pageviews (human users only), available since 2015-07-01. */
export interface WikimediaParams {
  project: string; // "en.wikipedia"
  article: string; // "Bitcoin"
  id: string; // "bitcoin"
  title: string;
}

const FIRST_DAY = isoToDay('2015-07-01');

export function parsePageviews(body: { items?: { timestamp: string; views: number }[] }): Point[] {
  return (body.items ?? []).map((it) => {
    const ts = it.timestamp; // "2024010100"
    return [isoToDay(`${ts.slice(0, 4)}-${ts.slice(4, 6)}-${ts.slice(6, 8)}`), it.views] as Point;
  });
}

const compact = (day: number) => dayToIso(day).replace(/-/g, '');

export const wikimediaConnector: SourceConnector<WikimediaParams> = {
  source: 'wikimedia',
  async fetch(job: IngestJob<WikimediaParams>, ctx): Promise<SeriesData[]> {
    const p = job.params;
    const start = Math.max(FIRST_DAY, ctx.sinceDay ?? FIRST_DAY);
    const end = ctx.today - 1;
    const url =
      `https://wikimedia.org/api/rest_v1/metrics/pageviews/per-article/${p.project}/all-access/user/` +
      `${encodeURIComponent(p.article)}/daily/${compact(start)}00/${compact(end)}00`;
    const body = await getJson(url, { bucket: 'wikimedia', minIntervalMs: 200 });
    return [{ meta: { id: `wiki.${p.id}`, title: p.title, unit: 'views', frequency: 'daily' }, points: parsePageviews(body) }];
  },
};
