import { Injectable } from '@nestjs/common';
import { candlesFor, DAY_MS, Kline, KlineInterval, mergeKlines } from '../domain/kline';
import { KlineSource } from './ports/kline-source';

/** USDT price history of a coin. Ranges longer than one page are fetched daily, page by page. */
@Injectable()
export class PriceHistoryService {
  constructor(private readonly source: KlineSource) {}

  history(symbol: string, interval: KlineInterval, days: number): Promise<Kline[]> {
    const pair = `${symbol.toUpperCase()}USDT`;
    if (days > this.source.pageSize) return this.dailyPages(pair, days);
    return this.source.fetch(pair, interval, Date.now() - days * DAY_MS, candlesFor(interval, days, this.source.pageSize));
  }

  private async dailyPages(pair: string, days: number): Promise<Kline[]> {
    const end = Date.now();
    const pages: Kline[][] = [];
    for (let start = end - days * DAY_MS; start < end; ) {
      const page = await this.source.fetch(pair, '1d', start, this.source.pageSize);
      if (page.length === 0) break;
      pages.push(page);
      if (page.length < this.source.pageSize) break;
      start = Date.parse(page[page.length - 1].timestamp) + DAY_MS;
    }
    return mergeKlines(pages);
  }
}
