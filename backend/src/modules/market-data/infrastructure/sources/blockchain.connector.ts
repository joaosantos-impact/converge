import { secToDay } from '../../domain/days';
import type { IngestJob, Point, SeriesData } from '../../domain/series';
import type { SourceConnector } from './source-connector';
import { getJson } from './http-client';

/** blockchain.com charts API (BTC only, free). Small payloads: always full history. */
export interface BlockchainParams {
  chart: string; // e.g. "estimated-transaction-volume-usd"
  id: string; // id suffix, e.g. "txVolumeUsd"
  title: string;
  unit?: string;
}

export function parseBlockchainChart(body: { values?: { x: number; y: number }[] }): Point[] {
  return (body.values ?? []).map((p) => [secToDay(p.x), p.y] as Point);
}

export const blockchainConnector: SourceConnector<BlockchainParams> = {
  source: 'blockchain',
  async fetch(job: IngestJob<BlockchainParams>): Promise<SeriesData[]> {
    const p = job.params;
    const body = await getJson(
      `https://api.blockchain.info/charts/${p.chart}?timespan=all&format=json&sampled=false`,
      { bucket: 'blockchain', minIntervalMs: 1500, timeoutMs: 60_000 },
    );
    return [{ meta: { id: `bc.btc.${p.id}`, title: p.title, unit: p.unit, frequency: 'daily' }, points: parseBlockchainChart(body) }];
  },
};
