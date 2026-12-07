import type { Company, FundamentalField } from '../../domain/companies';
import type { IngestJob, SeriesData } from '../../domain/series';
import type { CompanyFacts } from './edgar-facts';
import { fundamentalSeries } from './edgar-fundamentals';
import { getJson } from './http-client';
import type { SourceConnector } from './source-connector';
import { fetchYahooSplits } from './yahoo.connector';

/**
 * SEC EDGAR company facts (XBRL from 10-K/10-Q filings). The SEC requires a
 * User-Agent with a contact (name and email); it comes from SEC_USER_AGENT
 * and is sent only to sec.gov. Limit: 10 requests per second.
 */
export type EdgarParams = Company;

const UNITS: Record<FundamentalField, string> = {
  assets: 'USD', assetsCurrent: 'USD', liabilities: 'USD', liabilitiesCurrent: 'USD', equity: 'USD', inventory: 'USD', debt: 'USD',
  shares: 'shares', revenueTtm: 'USD', netIncomeTtm: 'USD', epsTtm: 'USD/share', dpsTtm: 'USD/share',
};

const factsUrl = (cik: number) => `https://data.sec.gov/api/xbrl/companyfacts/CIK${String(cik).padStart(10, '0')}.json`;

export const edgarConnector: SourceConnector<EdgarParams> = {
  source: 'edgar',
  requiresEnv: 'SEC_USER_AGENT',
  async fetch(job: IngestJob<EdgarParams>, ctx): Promise<SeriesData[]> {
    const p = job.params;
    const headers = { 'User-Agent': ctx.env.SEC_USER_AGENT as string };
    const body = await getJson<CompanyFacts>(factsUrl(p.cik), { bucket: 'edgar', minIntervalMs: 200, timeoutMs: 60_000, headers });
    const splits = await fetchYahooSplits(p.symbol);
    return fundamentalSeries(body, splits)
      .filter(([, points]) => points.length)
      .map(([field, points]) => ({ meta: { id: `edgar.${p.alias}.${field}`, title: `${p.name}: ${field}`, unit: UNITS[field], frequency: 'quarterly' }, points }));
  },
};
