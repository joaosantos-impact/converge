import { secToDay } from '../../domain/days';
import type { Point, SeriesData } from '../../domain/series';
import type { SourceConnector } from './source-connector';
import { getJson } from './http-client';

/** DefiLlama stablecoins: total circulating USD-pegged supply since 2017-11. */
export function parseStablecoinTotal(
  rows: { date: string; totalCirculatingUSD?: { peggedUSD?: number } }[],
): Point[] {
  const out: Point[] = [];
  for (const r of rows) {
    const v = r.totalCirculatingUSD?.peggedUSD;
    if (typeof v === 'number') out.push([secToDay(Number(r.date)), v]);
  }
  return out;
}

export const defiLlamaConnector: SourceConnector = {
  source: 'defillama',
  async fetch(): Promise<SeriesData[]> {
    const rows = await getJson('https://stablecoins.llama.fi/stablecoincharts/all', { bucket: 'defillama', timeoutMs: 60_000 });
    return [
      {
        meta: { id: 'llama.stablecoins.totalUsd', title: 'Total stablecoin supply (USD-pegged)', unit: 'USD', frequency: 'daily' },
        points: parseStablecoinTotal(rows),
      },
    ];
  },
};
