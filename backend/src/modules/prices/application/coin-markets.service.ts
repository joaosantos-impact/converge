import { Injectable, Logger } from '@nestjs/common';
import { notFound } from '../../../shared/errors/application-error';
import { LruCache } from '../../../shared/cache/lru-cache';
import { DAY_MS } from '../domain/kline';
import { joinHistory, toDaily, type CoinHistory, type CoinMarket, type DailySeries } from '../domain/coin-market';
import { CoinMarketSource } from './ports/coin-market-source';
import { PriceHistoryService } from './price-history.service';

export const COINS_PER_PAGE = 100;
export const MAX_COIN_PAGES = 5;
const LIST_TTL_MS = 2 * 60_000;
const COIN_TTL_MS = 5 * 60_000;
/** The provider's free history; older prices come from the exchange. */
const RECENT_DAYS = 365;
const EXCHANGE_DAYS = 2555;
/** How many last good answers to keep (lists and the most recently opened coins). */
const MAX_FALLBACKS = 300;

export interface CoinDetail {
  coin: CoinMarket;
  history: CoinHistory;
}

/** The coin market table and each coin's page. Keeps the last good answer for when the provider rate-limits us. */
@Injectable()
export class CoinMarketsService {
  private readonly log = new Logger(CoinMarketsService.name);
  private readonly lists = new LruCache<CoinMarket[]>(LIST_TTL_MS, MAX_COIN_PAGES);
  private readonly coins = new LruCache<CoinDetail>(COIN_TTL_MS, 200);
  private readonly lastGood = new Map<string, unknown>();

  constructor(
    private readonly source: CoinMarketSource,
    private readonly prices: PriceHistoryService,
  ) {}

  list(page: number): Promise<CoinMarket[]> {
    return this.withFallback(`list:${page}`, () => this.lists.get(String(page), () => this.source.markets(page, COINS_PER_PAGE)));
  }

  coin(id: string): Promise<CoinDetail> {
    return this.withFallback(`coin:${id}`, () => this.coins.get(id, () => this.loadCoin(id)));
  }

  private async loadCoin(id: string): Promise<CoinDetail> {
    const coin = this.fromLists(id) ?? (await this.source.markets(1, 1, [id]))[0];
    if (!coin) throw notFound('Moeda não encontrada.');
    const [recent, older] = await Promise.all([this.source.history(id, RECENT_DAYS), this.exchangeHistory(coin.symbol)]);
    const price = joinHistory(older, toDaily(recent.price));
    return { coin, history: { price, marketCap: toDaily(recent.marketCap), volume: toDaily(recent.volume) } };
  }

  /** The coin's row from a table page already fetched (saves a request to the provider). */
  private fromLists(id: string): CoinMarket | undefined {
    for (let page = 1; page <= MAX_COIN_PAGES; page++) {
      const hit = (this.lastGood.get(`list:${page}`) as CoinMarket[] | undefined)?.find((c) => c.id === id);
      if (hit) return hit;
    }
    return undefined;
  }

  /** Daily closes against USDT from the exchange, when it lists the coin. */
  private async exchangeHistory(symbol: string): Promise<DailySeries> {
    try {
      const candles = await this.prices.history(symbol, '1d', EXCHANGE_DAYS);
      return { t: candles.map((k) => Math.floor(Date.parse(k.timestamp) / DAY_MS)), v: candles.map((k) => k.close) };
    } catch {
      return { t: [], v: [] };
    }
  }

  private remember(key: string, value: unknown) {
    this.lastGood.delete(key);
    this.lastGood.set(key, value);
    if (this.lastGood.size > MAX_FALLBACKS) this.lastGood.delete(this.lastGood.keys().next().value as string);
  }

  private async withFallback<T>(key: string, load: () => Promise<T>): Promise<T> {
    try {
      const value = await load();
      this.remember(key, value);
      return value;
    } catch (err) {
      const stale = this.lastGood.get(key) as T | undefined;
      if (stale === undefined) throw err;
      this.log.warn(`${key}: ${(err as Error).message}; serving the last good answer`);
      return stale;
    }
  }
}
