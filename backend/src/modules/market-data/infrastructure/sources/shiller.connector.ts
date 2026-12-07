import { isoToDay } from '../../domain/days';
import type { Point, SeriesData } from '../../domain/series';
import type { SourceConnector } from './source-connector';
import { getText } from './http-client';

/**
 * Robert Shiller's monthly S&P 500 data since 1871 (price, dividends, earnings,
 * CPI, 10-year rate, CAPE), as the public CSV kept by the "datasets" project
 * (Open Data Commons PDDL). The original is an .xls on shillerdata.com.
 */
const URL = 'https://raw.githubusercontent.com/datasets/s-and-p-500/main/data/data.csv';

export const SHILLER_COLUMNS: Record<string, { id: string; title: string; unit?: string }> = {
  SP500: { id: 'price', title: 'S&P 500 (monthly average)', unit: 'points' },
  Dividend: { id: 'dividend', title: 'S&P 500 dividends (12-month)', unit: 'USD' },
  Earnings: { id: 'earnings', title: 'S&P 500 earnings (12-month)', unit: 'USD' },
  'Consumer Price Index': { id: 'cpi', title: 'CPI (Shiller)', unit: 'index' },
  'Long Interest Rate': { id: 'gs10', title: '10-year interest rate (Shiller)', unit: '%' },
  'Real Price': { id: 'realPrice', title: 'S&P 500 real price', unit: 'points (today USD)' },
  'Real Dividend': { id: 'realDividend', title: 'S&P 500 real dividends', unit: 'USD (today)' },
  'Real Earnings': { id: 'realEarnings', title: 'S&P 500 real earnings', unit: 'USD (today)' },
  PE10: { id: 'cape', title: 'Shiller PE (CAPE)', unit: 'ratio' },
};

export function parseShillerCsv(csv: string): Map<string, Point[]> {
  const lines = csv.trim().split(/\r?\n/);
  const header = lines[0].split(',');
  const out = new Map<string, Point[]>();
  for (let i = 1; i < lines.length; i++) {
    const cells = lines[i].split(',');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(cells[0])) continue;
    const day = isoToDay(cells[0]);
    header.forEach((h, j) => {
      const col = SHILLER_COLUMNS[h];
      if (!col || cells[j] === undefined || cells[j] === '') return;
      const v = Number(cells[j]);
      if (!Number.isFinite(v)) return;
      const id = `shiller.${col.id}`;
      let arr = out.get(id);
      if (!arr) out.set(id, (arr = []));
      arr.push([day, v]);
    });
  }
  return out;
}

export const shillerConnector: SourceConnector = {
  source: 'shiller',
  async fetch(): Promise<SeriesData[]> {
    const parsed = parseShillerCsv(await getText(URL, { bucket: 'shiller' }));
    return Object.values(SHILLER_COLUMNS).map((c) => ({
      meta: { id: `shiller.${c.id}`, title: c.title, unit: c.unit, frequency: 'monthly' as const },
      points: parsed.get(`shiller.${c.id}`) ?? [],
    }));
  },
};
