/**
 * US companies with fundamentals from SEC EDGAR. `alias` matches the Yahoo
 * price series (`yahoo.{alias}.close`). Berkshire is left out: its per-share
 * figures are per Class A share, while the price we track is Class B.
 */
export interface Company {
  alias: string;
  symbol: string;
  cik: number;
  name: string;
}

export const COMPANIES: Company[] = [
  { alias: 'aapl', symbol: 'AAPL', cik: 320193, name: 'Apple' },
  { alias: 'msft', symbol: 'MSFT', cik: 789019, name: 'Microsoft' },
  { alias: 'nvda', symbol: 'NVDA', cik: 1045810, name: 'NVIDIA' },
  { alias: 'amzn', symbol: 'AMZN', cik: 1018724, name: 'Amazon' },
  { alias: 'googl', symbol: 'GOOGL', cik: 1652044, name: 'Alphabet' },
  { alias: 'meta', symbol: 'META', cik: 1326801, name: 'Meta Platforms' },
  { alias: 'tsla', symbol: 'TSLA', cik: 1318605, name: 'Tesla' },
  { alias: 'jpm', symbol: 'JPM', cik: 19617, name: 'JPMorgan Chase' },
  { alias: 'mstr', symbol: 'MSTR', cik: 1050446, name: 'Strategy (MicroStrategy)' },
  { alias: 'coin', symbol: 'COIN', cik: 1679788, name: 'Coinbase' },
];

/** Fundamental series stored per company: `edgar.{alias}.{field}`. */
export const FUNDAMENTAL_FIELDS = [
  'assets', 'assetsCurrent', 'liabilities', 'liabilitiesCurrent', 'equity', 'inventory', 'debt', 'shares',
  'revenueTtm', 'netIncomeTtm', 'epsTtm', 'dpsTtm',
] as const;

export type FundamentalField = (typeof FUNDAMENTAL_FIELDS)[number];
