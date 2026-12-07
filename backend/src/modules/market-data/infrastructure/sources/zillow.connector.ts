import { isoToDay } from '../../domain/days';
import type { Point, SeriesData } from '../../domain/series';
import type { SourceConnector } from './source-connector';
import { splitCsvLine } from './csv';
import { getText } from './http-client';

/**
 * Zillow Home Value Index (ZHVI, all homes, middle tier, smoothed and seasonally
 * adjusted), United States row of the metro file. Columns are month-end dates;
 * values are stored on the first day of the month like other monthly series.
 * https://www.zillow.com/research/data/
 */
const URL = 'https://files.zillowstatic.com/research/public_csvs/zhvi/Metro_zhvi_uc_sfrcondo_tier_0.33_0.67_sm_sa_month.csv';

export function parseZillowUs(csv: string): Point[] {
  const lines = csv.split(/\r?\n/);
  const header = splitCsvLine(lines[0]);
  const row = lines.map(splitCsvLine).find((cells) => cells[header.indexOf('RegionName')] === 'United States');
  if (!row) return [];
  const points: Point[] = [];
  header.forEach((h, i) => {
    const v = Number(row[i]);
    if (/^\d{4}-\d{2}-\d{2}$/.test(h) && row[i] !== '' && Number.isFinite(v)) points.push([isoToDay(`${h.slice(0, 7)}-01`), v]);
  });
  return points;
}

export const zillowConnector: SourceConnector = {
  source: 'zillow',
  async fetch(): Promise<SeriesData[]> {
    const points = parseZillowUs(await getText(URL, { bucket: 'zillow', timeoutMs: 60_000 }));
    return [{ meta: { id: 'zillow.zhvi.us', title: 'Zillow Home Value Index, United States', unit: 'USD', frequency: 'monthly' }, points }];
  },
};
