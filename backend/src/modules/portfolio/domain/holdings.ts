/** One balance of one exchange account. */
export interface AccountBalance {
  asset: string;
  total: number;
  usdValue: number;
  exchange: string;
}

export interface ExchangeAmount {
  exchange: string;
  amount: number;
  usdValue: number;
}

/** An asset summed across exchanges. */
export interface Holding {
  asset: string;
  totalAmount: number;
  totalValue: number;
  price: number;
  exchanges: string[];
  exchangeBreakdown: ExchangeAmount[];
  percentOfPortfolio: number;
}

export interface ExchangeShare {
  name: string;
  value: number;
  percentage: number;
}

const DUST = 0.0001;

export function withoutDust<T extends { total: number }>(balances: T[]): T[] {
  return balances.filter((b) => b.total > DUST);
}

export function totalValue(balances: { usdValue: number }[]): number {
  return balances.reduce((sum, b) => sum + b.usdValue, 0);
}

/** Holdings by asset, largest first, with average price and share of the portfolio. */
export function aggregateHoldings(balances: AccountBalance[]): Holding[] {
  const byAsset = new Map<string, Holding>();
  for (const b of balances) {
    const holding = byAsset.get(b.asset);
    if (holding) addTo(holding, b);
    else byAsset.set(b.asset, newHolding(b));
  }
  const total = totalValue(balances);
  const holdings = [...byAsset.values()];
  for (const h of holdings) {
    h.price = h.totalAmount > 0 ? h.totalValue / h.totalAmount : 0;
    h.percentOfPortfolio = total > 0 ? (h.totalValue / total) * 100 : 0;
  }
  return holdings.sort((a, b) => b.totalValue - a.totalValue);
}

function newHolding(b: AccountBalance): Holding {
  return {
    asset: b.asset,
    totalAmount: b.total,
    totalValue: b.usdValue,
    price: b.total > 0 ? b.usdValue / b.total : 0,
    exchanges: b.exchange ? [b.exchange] : [],
    exchangeBreakdown: [{ exchange: b.exchange, amount: b.total, usdValue: b.usdValue }],
    percentOfPortfolio: 0,
  };
}

function addTo(h: Holding, b: AccountBalance) {
  h.totalAmount += b.total;
  h.totalValue += b.usdValue;
  if (b.exchange && !h.exchanges.includes(b.exchange)) h.exchanges.push(b.exchange);
  const entry = h.exchangeBreakdown.find((e) => e.exchange === b.exchange);
  if (entry) {
    entry.amount += b.total;
    entry.usdValue += b.usdValue;
  } else {
    h.exchangeBreakdown.push({ exchange: b.exchange, amount: b.total, usdValue: b.usdValue });
  }
}

export function exchangeShares(balances: AccountBalance[]): ExchangeShare[] {
  const byExchange = new Map<string, number>();
  for (const b of balances) byExchange.set(b.exchange, (byExchange.get(b.exchange) || 0) + b.usdValue);
  const total = totalValue(balances);
  return [...byExchange.entries()].map(([name, value]) => ({ name, value, percentage: total > 0 ? (value / total) * 100 : 0 }));
}

/** Change against an earlier total, absolute and in %. */
export function changeSince(current: number, previous: number | null): { change: number; percent: number } {
  if (previous === null) return { change: 0, percent: 0 };
  return { change: current - previous, percent: previous > 0 ? ((current - previous) / previous) * 100 : 0 };
}
