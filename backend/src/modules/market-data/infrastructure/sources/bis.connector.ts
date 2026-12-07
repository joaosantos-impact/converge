import { isoToDay } from '../../domain/days';
import type { Point, SeriesData } from '../../domain/series';
import type { SourceConnector } from './source-connector';
import { parseCsvRecords } from './csv';
import { getText } from './http-client';

/**
 * BIS central bank policy rates, monthly (end of period), one series per
 * economy (ISO2, plus XM for the euro area). https://data.bis.org/topics/CBPOL
 */
const URL = 'https://stats.bis.org/api/v2/data/dataflow/BIS/WS_CBPOL/1.0/M.?format=csv';

export function parseBisPolicyRates(csv: string): Map<string, Point[]> {
  const out = new Map<string, Point[]>();
  for (const r of parseCsvRecords(csv)) {
    const v = Number(r.OBS_VALUE);
    if (!/^[A-Z0-9]{2}$/.test(r.REF_AREA) || !/^\d{4}-\d{2}$/.test(r.TIME_PERIOD) || r.OBS_VALUE === '' || !Number.isFinite(v)) continue;
    const points = out.get(r.REF_AREA) ?? [];
    points.push([isoToDay(`${r.TIME_PERIOD}-01`), v]);
    out.set(r.REF_AREA, points);
  }
  return out;
}

export const bisConnector: SourceConnector = {
  source: 'bis',
  async fetch(): Promise<SeriesData[]> {
    const parsed = parseBisPolicyRates(await getText(URL, { bucket: 'bis', timeoutMs: 60_000 }));
    return [...parsed].map(([area, points]) => ({
      meta: { id: `bis.policy.${area}`, title: `Central bank policy rate (${area})`, unit: '%', frequency: 'monthly' as const },
      points,
    }));
  },
};
