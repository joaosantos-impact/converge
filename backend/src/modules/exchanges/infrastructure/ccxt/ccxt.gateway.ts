import { Injectable, Logger } from '@nestjs/common';
import ccxt from 'ccxt';
import type { ExchangeCredentials } from '../../domain/exchange-account';
import { AssetBalance, ClientMarketType, DelistedHandler, ExchangeGateway, ExchangeSession, FetchedTrade, MarketType } from '../../application/ports/exchange-gateway';
import { baseAssets, isBinance, symbolsFor } from './ccxt-markets';
import { fetchTradesOf } from './ccxt-trade-history';
import { loadSharedMarkets, shareThrottler, sharedTickers } from './ccxt-shared';

/* eslint-disable @typescript-eslint/no-explicit-any -- CCXT clients are untyped */

const log = new Logger('CcxtGateway');

/** ExchangeGateway over CCXT, with its built-in rate limiting. */
@Injectable()
export class CcxtGateway extends ExchangeGateway {
  open(credentials: ExchangeCredentials, marketType: ClientMarketType = 'spot'): ExchangeSession {
    return new CcxtSession(createClient(credentials, marketType));
  }

  async verify(credentials: ExchangeCredentials): Promise<void> {
    await createClient(credentials, 'spot').fetchBalance();
  }
}

function createClient(credentials: ExchangeCredentials, marketType: ClientMarketType): any {
  const ExchangeClass = (ccxt as any)[credentials.exchange];
  if (!ExchangeClass) throw new Error(`Exchange ${credentials.exchange} is not supported`);
  const client = new ExchangeClass({
    apiKey: credentials.apiKey,
    secret: credentials.apiSecret,
    password: credentials.apiPassphrase ?? undefined,
    enableRateLimit: true,
    options: { defaultType: marketType },
  });
  shareThrottler(client);
  return client;
}

class CcxtSession implements ExchangeSession {
  constructor(private readonly client: any) {}

  loadMarkets(): Promise<void> {
    return loadSharedMarkets(this.client);
  }

  async balances(): Promise<AssetBalance[]> {
    const balance = await this.client.fetchBalance();
    return Object.entries(balance.total as Record<string, number>)
      .filter(([, amount]) => amount && amount > 0)
      .map(([asset, total]) => ({ asset, free: balance.free[asset] || 0, locked: balance.used[asset] || 0, total: total || 0 }));
  }

  async lastPrices(): Promise<Map<string, number>> {
    const prices = new Map<string, number>();
    try {
      const tickers = await sharedTickers(this.client);
      for (const [symbol, ticker] of Object.entries(tickers)) if (ticker.last && ticker.last > 0) prices.set(symbol, ticker.last);
    } catch (error) {
      log.error('Failed to fetch all tickers:', error);
    }
    return prices;
  }

  spotBaseAssets(): string[] {
    return baseAssets(this.client?.markets || {}, 'spot', isBinance(this.client));
  }

  trades(assets: string[], since: number, marketType: MarketType, onDelisted: DelistedHandler): Promise<FetchedTrade[]> {
    const symbols = symbolsFor(this.client.markets || {}, assets, marketType, isBinance(this.client));
    return fetchTradesOf(this.client, symbols, since, marketType, onDelisted);
  }
}
