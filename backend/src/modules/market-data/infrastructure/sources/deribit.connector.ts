import type { IngestJob, Point, SeriesData } from '../../domain/series';
import type { SourceConnector } from './source-connector';
import { getJson } from './http-client';

/**
 * Deribit options open interest. Only the current value is available, so we
 * store one snapshot per day (stamped on the day of the run).
 */
export interface DeribitParams {
  currency: 'BTC' | 'ETH';
}

export function sumOptionsOpenInterest(rows: { open_interest: number; underlying_price?: number }[]) {
  let coins = 0;
  let usd = 0;
  for (const r of rows) {
    const oi = Number(r.open_interest) || 0;
    coins += oi;
    usd += oi * (Number(r.underlying_price) || 0);
  }
  return { coins, usd };
}

export const deribitConnector: SourceConnector<DeribitParams> = {
  source: 'deribit',
  async fetch(job: IngestJob<DeribitParams>, ctx): Promise<SeriesData[]> {
    const c = job.params.currency;
    const body = await getJson<{ result: { open_interest: number; underlying_price?: number }[] }>(
      `https://www.deribit.com/api/v2/public/get_book_summary_by_currency?currency=${c}&kind=option`,
      { bucket: 'deribit', minIntervalMs: 500 },
    );
    const { coins, usd } = sumOptionsOpenInterest(body.result ?? []);
    const today: Point[] = [[ctx.today, coins]];
    const todayUsd: Point[] = [[ctx.today, usd]];
    return [
      { meta: { id: `deribit.${c.toLowerCase()}.optionsOi`, title: `${c} options open interest (Deribit)`, unit: c, frequency: 'daily' }, points: today },
      { meta: { id: `deribit.${c.toLowerCase()}.optionsOiUsd`, title: `${c} options open interest (Deribit)`, unit: 'USD', frequency: 'daily' }, points: todayUsd },
    ];
  },
};
