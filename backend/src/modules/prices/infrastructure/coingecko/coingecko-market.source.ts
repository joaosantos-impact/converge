import { Injectable } from '@nestjs/common';
import { CoinMarketSource, CoinMarketSourceError, RawHistory } from '../../application/ports/coin-market-source';
import { thin, type CoinMarket } from '../../domain/coin-market';

const BASE = 'https://api.coingecko.com/api/v3';
const TIMEOUT_MS = 10_000;
/** Wait this long after a 429 without `retry-after`. */
const DEFAULT_BACKOFF_S = 60;

type Raw = Record<string, unknown>;

const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const str = (v: unknown): string | null => (typeof v === 'string' && v ? v : null);

/** CoinGecko's public API (no key; history limited to the last 365 days). */
@Injectable()
export class CoinGeckoMarketSource extends CoinMarketSource {
  /** After a 429 we stay away until then, so the limit is not extended by our own retries. */
  private blockedUntil = 0;

  async markets(page: number, perPage: number, ids?: string[]): Promise<CoinMarket[]> {
    const qs = new URLSearchParams({
      vs_currency: 'usd',
      order: 'market_cap_desc',
      per_page: String(perPage),
      page: String(page),
      sparkline: 'true',
      price_change_percentage: '1h,24h,7d,30d,1y',
    });
    if (ids?.length) qs.set('ids', ids.join(','));
    const rows = await this.get<Raw[]>(`/coins/markets?${qs}`);
    return rows.map(toCoinMarket);
  }

  async history(id: string, days: number): Promise<RawHistory> {
    const qs = new URLSearchParams({ vs_currency: 'usd', days: String(days), interval: 'daily' });
    const raw = await this.get<{ prices?: [number, number][]; market_caps?: [number, number][]; total_volumes?: [number, number][] }>(`/coins/${encodeURIComponent(id)}/market_chart?${qs}`);
    return { price: raw.prices ?? [], marketCap: raw.market_caps ?? [], volume: raw.total_volumes ?? [] };
  }

  private async get<T>(path: string): Promise<T> {
    if (Date.now() < this.blockedUntil) throw new CoinMarketSourceError('CoinGecko: rate limited');
    const response = await fetch(`${BASE}${path}`, { headers: { accept: 'application/json' }, signal: AbortSignal.timeout(TIMEOUT_MS) }).catch((err: Error) => {
      throw new CoinMarketSourceError(`CoinGecko: ${err.message}`);
    });
    if (response.status === 429) this.blockedUntil = Date.now() + (Number(response.headers.get('retry-after')) || DEFAULT_BACKOFF_S) * 1000;
    if (!response.ok) throw new CoinMarketSourceError(`CoinGecko: HTTP ${response.status}`);
    return (await response.json()) as T;
  }
}

function toCoinMarket(r: Raw): CoinMarket {
  const spark = (r.sparkline_in_7d as { price?: number[] } | undefined)?.price ?? [];
  return {
    id: String(r.id),
    symbol: String(r.symbol ?? '').toUpperCase(),
    name: String(r.name ?? r.id),
    image: str(r.image),
    rank: num(r.market_cap_rank),
    price: num(r.current_price),
    change1h: num(r.price_change_percentage_1h_in_currency),
    change24h: num(r.price_change_percentage_24h_in_currency),
    change7d: num(r.price_change_percentage_7d_in_currency),
    change30d: num(r.price_change_percentage_30d_in_currency),
    change1y: num(r.price_change_percentage_1y_in_currency),
    marketCap: num(r.market_cap),
    fdv: num(r.fully_diluted_valuation),
    volume24h: num(r.total_volume),
    high24h: num(r.high_24h),
    low24h: num(r.low_24h),
    circulating: num(r.circulating_supply),
    totalSupply: num(r.total_supply),
    maxSupply: num(r.max_supply),
    ath: num(r.ath),
    athDate: str(r.ath_date),
    atl: num(r.atl),
    atlDate: str(r.atl_date),
    sparkline: thin(spark.filter((v) => Number.isFinite(v))),
  };
}
