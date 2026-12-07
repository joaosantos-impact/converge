import { Logger } from '@nestjs/common';
import type { DelistedHandler, FetchedTrade, MarketType } from '../../application/ports/exchange-gateway';
import { isBinance } from './ccxt-markets';

/* eslint-disable @typescript-eslint/no-explicit-any -- CCXT clients and trades are untyped */

type Trade = Omit<FetchedTrade, 'marketType'>;
type Cursor = { fromId: string } | { since?: number };

const PAGE_SIZE = 1000;
/** 200 pages x 1000 = 200k trades per symbol. */
const MAX_PAGES = 200;
/** Binance's `since` only reaches ~3 months back; older history is paged by trade id from 0. */
const BINANCE_SINCE_LIMIT_MS = 180 * 24 * 60 * 60 * 1000;
const BATCH_SIZE = 4;
const BATCH_DELAY_MS = 400;
const RATE_LIMIT_PAUSE_MS = 65_000;

const log = new Logger('CcxtTradeHistory');
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Trades of many symbols, a few at a time to stay under the rate limits. Throws on the first failure. */
export async function fetchTradesOf(client: any, symbols: string[], since: number, marketType: MarketType, onDelisted: DelistedHandler): Promise<FetchedTrade[]> {
  const all: FetchedTrade[] = [];
  for (let i = 0; i < symbols.length; i += BATCH_SIZE) {
    if (i > 0) await sleep(BATCH_DELAY_MS);
    const batch = symbols.slice(i, i + BATCH_SIZE);
    const results = await Promise.allSettled(batch.map((symbol) => symbolTrades(client, symbol, since, marketType, onDelisted)));
    for (const result of results) {
      if (result.status === 'rejected') await failBatch(client, result.reason);
      else all.push(...result.value.map((t) => ({ ...t, marketType })));
    }
  }
  return all;
}

async function failBatch(client: any, reason: unknown): Promise<never> {
  const message = (reason as Error)?.message ?? '';
  if (message.includes('429') || message.includes('Too Many Requests')) {
    log.warn(`Rate limit (429) on ${client?.id || client?.name || 'exchange'}, waiting 65s`);
    await sleep(RATE_LIMIT_PAUSE_MS);
  }
  throw reason;
}

/** One symbol's trades; a delisted symbol is reported and yields none. */
async function symbolTrades(client: any, symbol: string, since: number, marketType: MarketType, onDelisted: DelistedHandler): Promise<Trade[]> {
  try {
    return await paginate(client, symbol, since);
  } catch (error) {
    if (!isBadSymbol(error)) {
      log.error(`Error fetching trades for ${symbol}:`, error);
      throw error;
    }
    log.debug(`Skipping ${symbol} (delisted or not available): ${(error as Error)?.message || error}`);
    onDelisted(symbol, client?.id || client?.name || 'unknown', marketType);
    return [];
  }
}

/** Page forward until a short page: by trade id on Binance, by time elsewhere. */
async function paginate(client: any, symbol: string, since: number): Promise<Trade[]> {
  const binance = isBinance(client);
  const byId = new Map<string, Trade>();
  let cursor: Cursor = binance && since < Date.now() - BINANCE_SINCE_LIMIT_MS ? { fromId: '0' } : { since };
  let pages = 0;
  for (; pages < MAX_PAGES; pages++) {
    const page = ((await fetchPage(client, symbol, cursor)) as any[]).map(toTrade);
    for (const t of page) if (!byId.has(t.id)) byId.set(t.id, t);
    if (page.length < PAGE_SIZE) break;
    cursor = nextCursor(page[page.length - 1], binance);
  }
  if (pages >= MAX_PAGES) log.warn(`fetchTrades ${symbol}: hit max pages (${MAX_PAGES}), got ${byId.size} trades`);
  return [...byId.values()];
}

function fetchPage(client: any, symbol: string, cursor: Cursor): Promise<unknown[]> {
  if ('fromId' in cursor) return client.fetchMyTrades(symbol, undefined, PAGE_SIZE, { fromId: cursor.fromId });
  return client.fetchMyTrades(symbol, cursor.since, PAGE_SIZE, undefined);
}

function nextCursor(last: Trade, binance: boolean): Cursor {
  return binance && last.id ? { fromId: String(last.id) } : { since: last.timestamp.getTime() + 1 };
}

function toTrade(trade: any): Trade {
  return {
    id: trade.id,
    symbol: trade.symbol,
    side: trade.side,
    type: trade.type || 'unknown',
    price: trade.price,
    amount: trade.amount,
    cost: trade.cost,
    fee: trade.fee?.cost || 0,
    feeCurrency: trade.fee?.currency || 'USDT',
    timestamp: new Date(trade.timestamp),
  };
}

function isBadSymbol(error: unknown): boolean {
  const err = error as Error;
  return err?.name === 'BadSymbol' || err?.constructor?.name === 'BadSymbol' || (typeof err?.message === 'string' && err.message.includes('does not have market symbol'));
}
