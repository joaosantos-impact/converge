/**
 * Which XBRL concepts make each fundamental series. Lists are in order of
 * preference: companies use different tags, and changed tags over time
 * (revenue moved to RevenueFromContractWithCustomer… in 2018).
 */
import type { FundamentalField } from '../../domain/companies';
import type { Point } from '../../domain/series';
import { adjustForSplits, combinePoints, CompanyFacts, Fact, instantPoints, readFacts, ttmPoints, withEarlierFallback } from './edgar-facts';
import type { Split } from './yahoo.connector';

const GAAP = 'us-gaap';

const CONCEPTS = {
  assets: ['Assets'],
  assetsCurrent: ['AssetsCurrent'],
  liabilities: ['Liabilities'],
  liabilitiesCurrent: ['LiabilitiesCurrent'],
  equity: ['StockholdersEquity', 'StockholdersEquityIncludingPortionAttributableToNoncontrollingInterest'],
  equityWithMinorities: ['StockholdersEquityIncludingPortionAttributableToNoncontrollingInterest', 'StockholdersEquity'],
  liabilitiesAndEquity: ['LiabilitiesAndStockholdersEquity'],
  inventory: ['InventoryNet'],
  debtTotal: ['LongTermDebt', 'LongTermDebtAndCapitalLeaseObligationsIncludingCurrentMaturities'],
  debtNoncurrent: ['LongTermDebtNoncurrent', 'LongTermDebtAndCapitalLeaseObligations'],
  debtCurrent: ['LongTermDebtCurrent', 'LongTermDebtAndCapitalLeaseObligationsCurrent'],
  commercialPaper: ['CommercialPaper'],
  shortTermBorrowings: ['ShortTermBorrowings'],
  revenue: ['Revenues', 'RevenueFromContractWithCustomerExcludingAssessedTax', 'SalesRevenueNet', 'RevenueFromContractWithCustomerIncludingAssessedTax', 'RevenuesNetOfInterestExpense'],
  netIncome: ['NetIncomeLoss', 'ProfitLoss'],
  eps: ['EarningsPerShareDiluted', 'EarningsPerShareBasicAndDiluted', 'EarningsPerShareBasic'],
  dps: ['CommonStockDividendsPerShareDeclared', 'CommonStockDividendsPerShareCashPaid'],
};

const usd = (body: CompanyFacts, key: keyof typeof CONCEPTS) => readFacts(body, GAAP, CONCEPTS[key], 'USD');
const instant = (body: CompanyFacts, key: keyof typeof CONCEPTS) => instantPoints(usd(body, key));

/** Total liabilities; where not tagged (some filers skip the line), total liabilities and equity minus equity. */
function liabilities(body: CompanyFacts): Point[] {
  const derived = combinePoints(instant(body, 'liabilitiesAndEquity'), instant(body, 'equityWithMinorities'), (a, b) => a - b);
  return withEarlierFallback(instant(body, 'liabilities'), derived);
}

/** Financial debt: long-term debt (with its current part) plus commercial paper and short-term borrowings. */
function debt(body: CompanyFacts): Point[] {
  const total = new Map(instant(body, 'debtTotal'));
  const noncurrent = new Map(instant(body, 'debtNoncurrent'));
  const current = new Map(instant(body, 'debtCurrent'));
  const extras = [new Map(instant(body, 'commercialPaper')), new Map(instant(body, 'shortTermBorrowings'))];
  const days = [...new Set([...total.keys(), ...noncurrent.keys()])].sort((a, b) => a - b);
  return days.map((d) => {
    const longTerm = total.get(d) ?? (noncurrent.get(d) as number) + (current.get(d) ?? 0);
    return [d, longTerm + extras.reduce((s, m) => s + (m.get(d) ?? 0), 0)];
  });
}

const perShare = (body: CompanyFacts, key: 'eps' | 'dps', splits: Split[]) => ttmPoints(adjustForSplits(readFacts(body, GAAP, CONCEPTS[key], 'USD/shares'), splits, 'perShare'));

/** Shares outstanding from the filing cover page; before a filer tagged it, the diluted quarterly weighted average. */
function shares(body: CompanyFacts, splits: Split[]): Point[] {
  const cover = readFacts(body, 'dei', ['EntityCommonStockSharesOutstanding'], 'shares');
  const weighted = readFacts(body, GAAP, ['WeightedAverageNumberOfDilutedSharesOutstanding'], 'shares')
    .filter((f) => f.start !== undefined && f.end - f.start <= 100)
    .map((f): Fact => ({ ...f, start: undefined }));
  const adjusted = (fs: Fact[]) => instantPoints(adjustForSplits(fs, splits, 'shares'));
  return withEarlierFallback(withEarlierFallback(adjusted(cover), adjusted(weighted)), impliedShares(body, splits));
}

/** Last resort for filers that tag share counts only per class (Alphabet): TTM net income over TTM diluted EPS. */
function impliedShares(body: CompanyFacts, splits: Split[]): Point[] {
  const implied = combinePoints(ttmPoints(usd(body, 'netIncome')), perShare(body, 'eps', splits), (n, e) => (Math.abs(e) > 1e-6 ? n / e : NaN));
  return implied.filter(([, v]) => Number.isFinite(v) && v > 0);
}

/** Every fundamental series of one company, split-adjusted to today's share count. */
export function fundamentalSeries(body: CompanyFacts, splits: Split[]): [FundamentalField, Point[]][] {
  return [
    ['assets', instant(body, 'assets')],
    ['assetsCurrent', instant(body, 'assetsCurrent')],
    ['liabilities', liabilities(body)],
    ['liabilitiesCurrent', instant(body, 'liabilitiesCurrent')],
    ['equity', instant(body, 'equity')],
    ['inventory', instant(body, 'inventory')],
    ['debt', debt(body)],
    ['shares', shares(body, splits)],
    ['revenueTtm', ttmPoints(usd(body, 'revenue'))],
    ['netIncomeTtm', ttmPoints(usd(body, 'netIncome'))],
    ['epsTtm', perShare(body, 'eps', splits)],
    ['dpsTtm', perShare(body, 'dps', splits)],
  ];
}
