import type { Point, SeriesData } from '../../domain/series';
import type { SourceConnector } from './source-connector';
import { getJson } from './http-client';

/**
 * Apple App Store top-free charts (US). The RSS feed only has today's
 * ranking, so the history accumulates one point per daily run.
 */
export interface AppleRankParams {
  /** Store genre id; undefined for the overall chart. */
  genre?: number;
  /** Series id suffix, e.g. "finance". */
  chart: string;
}

/** Apps tracked in each chart: series id part → App Store app id. */
export const APPLE_APPS: Record<string, string> = { coinbase: '886427730' };

interface RssEntry {
  id?: { attributes?: { 'im:id'?: string } };
}

/** 1-based rank of each tracked app in the feed; apps outside it are left out. */
export function parseAppRanks(body: { feed?: { entry?: RssEntry[] } }): Map<string, number> {
  const ids = (body.feed?.entry ?? []).map((e) => e.id?.attributes?.['im:id']);
  const ranks = new Map<string, number>();
  for (const [name, appId] of Object.entries(APPLE_APPS)) {
    const i = ids.indexOf(appId);
    if (i >= 0) ranks.set(name, i + 1);
  }
  return ranks;
}

export const appleConnector: SourceConnector<AppleRankParams> = {
  source: 'apple',
  async fetch(job, ctx): Promise<SeriesData[]> {
    const p = job.params;
    const genre = p.genre ? `/genre=${p.genre}` : '';
    const body = await getJson(`https://itunes.apple.com/us/rss/topfreeapplications/limit=200${genre}/json`, { bucket: 'apple' });
    return [...parseAppRanks(body)].map(([name, rank]) => ({
      meta: { id: `apple.${p.chart}.${name}`, title: `App Store rank (${p.chart}): ${name}`, unit: 'rank', frequency: 'daily' as const },
      points: [[ctx.today, rank] as Point],
    }));
  },
};
