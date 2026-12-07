import { secToDay } from '../../domain/days';
import type { Point, SeriesData } from '../../domain/series';
import type { SourceConnector } from './source-connector';
import { getJson } from './http-client';

/** alternative.me Crypto Fear & Greed Index, full history since 2018-02. */
export function parseFearGreed(body: { data?: { value: string; timestamp: string }[] }): Point[] {
  return (body.data ?? []).map((d) => [secToDay(Number(d.timestamp)), Number(d.value)] as Point);
}

export const alternativeConnector: SourceConnector = {
  source: 'alternative',
  async fetch(): Promise<SeriesData[]> {
    const body = await getJson('https://api.alternative.me/fng/?limit=0&format=json', { bucket: 'alternative' });
    return [{ meta: { id: 'alt.fng', title: 'Crypto Fear & Greed Index', unit: '0-100', frequency: 'daily' }, points: parseFearGreed(body) }];
  },
};
