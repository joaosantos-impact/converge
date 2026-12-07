import { Injectable } from '@nestjs/common';
import { KlineSource, KlineSourceError } from '../../application/ports/kline-source';
import type { Kline, KlineInterval } from '../../domain/kline';

const BASE = 'https://api.binance.com/api/v3/klines';

/** Binance spot klines (public endpoint). */
@Injectable()
export class BinanceKlineSource extends KlineSource {
  readonly pageSize = 1000;

  async fetch(pair: string, interval: KlineInterval, startTime: number, limit: number): Promise<Kline[]> {
    const qs = new URLSearchParams({ symbol: pair, interval, startTime: String(startTime), limit: String(limit) });
    const response = await fetch(`${BASE}?${qs}`);
    if (!response.ok) throw new KlineSourceError(`Binance klines: HTTP ${response.status}`);
    const rows = (await response.json()) as (number | string)[][];
    return rows.map(toKline);
  }
}

function toKline(k: (number | string)[]): Kline {
  return {
    timestamp: new Date(Number(k[0])).toISOString(),
    open: parseFloat(String(k[1])),
    high: parseFloat(String(k[2])),
    low: parseFloat(String(k[3])),
    close: parseFloat(String(k[4])),
    volume: parseFloat(String(k[5])),
  };
}
