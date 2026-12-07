import { Injectable } from '@nestjs/common';
import { notFound } from '../../../shared/errors/application-error';
import { DAY_MS } from '../domain/kline';
import { joinHistory, toDaily, type CoinHistory, type CoinMarket, type DailySeries } from '../domain/coin-market';
import { CoinMarketSource } from './ports/coin-market-source';
import { SharedStore } from './ports/shared-store';
import { PriceHistoryService } from './price-history.service';
import { StaleCache } from './stale-cache';

export const COINS_PER_PAGE = 100;
export const MAX_COIN_PAGES = 5;

const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY_S = 24 * 3600;
/** How long each piece is fresh, and how long a stale copy is kept as a fallback. */
const LIST = { freshMs: 2 * MIN, keepS: 7 * DAY_S };
const ROW = { freshMs: 2 * MIN, keepS: DAY_S };
/** Daily prices: the live price comes from the exchange stream, so half a day is plenty. */
const HISTORY = { freshMs: 12 * HOUR, keepS: 3 * DAY_S };
/** The provider's free history; older prices come from the exchange. */
const RECENT_DAYS = 365;
const EXCHANGE_DAYS = 2555;

export interface CoinDetail {
  coin: CoinMarket;
  history: CoinHistory;
}

/**
 * The coin market table and each coin's page. Provider data lives in the shared store, so the
 * number of provider calls follows how many coins are opened, not how many people open them.
 */
@Injectable()
export class CoinMarketsService {
  private readonly cache: StaleCache;

  constructor(
    private readonly source: CoinMarketSource,
    private readonly prices: PriceHistoryService,
    private readonly store: SharedStore,
  ) {
    this.cache = new StaleCache(store);
  }

  list(page: number): Promise<CoinMarket[]> {
    return this.cache.get(`list:${page}`, LIST.freshMs, LIST.keepS, () => this.source.markets(page, COINS_PER_PAGE));
  }

  async coin(id: string): Promise<CoinDetail> {
    const coin = await this.row(id);
    const history = await this.cache.get(`history:${id}`, HISTORY.freshMs, HISTORY.keepS, () => this.loadHistory(id, coin.symbol));
    return { coin, history };
  }

  /** The coin's row: from a table page already stored, else asked for on its own. */
  private row(id: string): Promise<CoinMarket> {
    return this.cache.get(`row:${id}`, ROW.freshMs, ROW.keepS, async () => {
      const coin = (await this.fromLists(id)) ?? (await this.source.markets(1, 1, [id]))[0];
      if (!coin) throw notFound('Moeda não encontrada.');
      return coin;
    });
  }

  private async fromLists(id: string): Promise<CoinMarket | undefined> {
    for (let page = 1; page <= MAX_COIN_PAGES; page++) {
      const hit = (await this.store.get<{ value: CoinMarket[] }>(`list:${page}`))?.value.find((c) => c.id === id);
      if (hit) return hit;
    }
    return undefined;
  }

  private async loadHistory(id: string, symbol: string): Promise<CoinHistory> {
    const [recent, older] = await Promise.all([this.source.history(id, RECENT_DAYS), this.exchangeHistory(symbol)]);
    return { price: joinHistory(older, toDaily(recent.price)), marketCap: toDaily(recent.marketCap), volume: toDaily(recent.volume) };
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
}
