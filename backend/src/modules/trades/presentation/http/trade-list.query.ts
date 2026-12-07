import type { TradeListQuery } from '../../application/trades.service';

export interface TradeListParams {
  days?: string;
  year?: string;
  symbol?: string;
  search?: string;
  side?: string;
  exchange?: string;
  marketType?: string;
  page?: string;
  limit?: string;
}

const MAX_LIMIT = 100_000;

/** Lenient parsing: anything invalid falls back to the default. `year` wins over `days`; days=0 = all time. */
export function parseTradeListQuery(p: TradeListParams): TradeListQuery {
  const year = p.year && p.year !== 'all' ? parseInt(p.year, 10) : null;
  const days = year == null && p.days ? Math.max(0, intOr(p.days, 0)) : 0;
  const asset = (p.symbol || p.search || '').trim().toUpperCase();
  return {
    days,
    year,
    asset: asset && asset !== 'ALL' ? asset : null,
    side: p.side === 'buy' || p.side === 'sell' ? p.side : null,
    exchange: p.exchange && p.exchange !== 'all' ? p.exchange : null,
    marketType: p.marketType === 'spot' || p.marketType === 'future' ? p.marketType : null,
    page: Math.max(1, intOr(p.page || '1', 1)),
    limit: Math.min(Math.max(1, intOr(p.limit || '20', 20)), MAX_LIMIT),
  };
}

function intOr(raw: string, fallback: number): number {
  const n = parseInt(raw, 10);
  return isNaN(n) ? fallback : n;
}
