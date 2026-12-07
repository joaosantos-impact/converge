import { Injectable, Logger } from '@nestjs/common';
import { ExchangeConnector } from '../../exchanges/application/exchange-connector';
import type { AssetBalance, DelistedHandler, ExchangeSession, FetchedTrade } from '../../exchanges/application/ports/exchange-gateway';
import type { StoredExchangeAccount } from '../../exchanges/domain/exchange-account';
import { usdValue } from '../../exchanges/domain/usd-value';
import { FALLBACK_BASE_ASSETS, historyStart, scanPlan } from '../domain/trade-history-start';
import { AccountRemovedError, AccountSyncRepository } from './ports/account-sync.repository';
import { ScanLog } from './ports/scan-log';

const MARKET_LOAD_ATTEMPTS = 3;
const RETRY_STEP_MS = 2000;
/** Derivatives markets as CCXT names them: Binance "future", Bybit/OKX "swap". */
const DERIVATIVES_TYPES = ['future', 'swap'] as const;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Syncs one exchange account: balances (valued in USD), then new spot and futures trades. */
@Injectable()
export class AccountSyncService {
  private readonly log = new Logger(AccountSyncService.name);

  constructor(
    private readonly data: AccountSyncRepository,
    private readonly connector: ExchangeConnector,
    private readonly scans: ScanLog,
  ) {}

  async sync(account: StoredExchangeAccount): Promise<void> {
    if (!(await this.data.exists(account.id))) {
      this.log.warn(`Skipping sync for ${account.name} (${account.exchange}): account was removed`);
      return;
    }
    const session = this.connector.open(account);
    await this.loadMarkets(session, account.exchange);
    const balances = await this.syncBalances(session, account);
    if (balances) await this.syncTrades(session, account, balances);
  }

  private async loadMarkets(session: ExchangeSession, exchange: string): Promise<void> {
    for (let attempt = 1; ; attempt++) {
      try {
        return await session.loadMarkets();
      } catch (err) {
        if (attempt === MARKET_LOAD_ATTEMPTS) throw cannotConnect(exchange, err, this.log);
        this.log.warn(`loadMarkets failed (attempt ${attempt}/${MARKET_LOAD_ATTEMPTS}), retrying in ${(attempt * RETRY_STEP_MS) / 1000}s...`);
        await sleep(attempt * RETRY_STEP_MS);
      }
    }
  }

  /** Null when the account was removed meanwhile. */
  private async syncBalances(session: ExchangeSession, account: StoredExchangeAccount): Promise<AssetBalance[] | null> {
    const prices = await session.lastPrices();
    const balances = await session.balances();
    const valued = balances.map((b) => ({ ...b, usdValue: usdValue(prices, b.asset, b.total) }));
    try {
      if (valued.length > 0) await this.data.replaceBalances(account.id, valued);
    } catch (err) {
      if (err instanceof AccountRemovedError) return this.removedDuringSync(account);
      throw err;
    }
    this.log.log(`Synced ${balances.length} balances from ${account.name} (${account.exchange})`);
    return balances;
  }

  private async syncTrades(session: ExchangeSession, account: StoredExchangeAccount, balances: AssetBalance[]): Promise<void> {
    const startedAt = Date.now();
    const start = historyStart(account.exchange, await this.data.lastTradeAt(account.id));
    const plan = scanPlan(start, await this.scans.lastFullScan(account.id), startedAt);
    const assets = await this.assetsToSync(session, account, balances, plan.full);
    if (plan.full) this.log.log(`Full scan for ${account.name}: ${assets.length} assets since ${new Date(plan.since).toISOString().slice(0, 10)} (${start.source})`);
    const onDelisted: DelistedHandler = (symbol, exchangeId, marketType) => void this.markDelisted(symbol, exchangeId, marketType);
    try {
      const spot = await this.store(account, await session.trades(assets, plan.since, 'spot', onDelisted));
      const futures = await this.syncFutures(account, assets, plan.since, onDelisted);
      await this.data.markSynced(account.id, spot + futures);
      if (plan.full) await this.scans.recordFullScan(account.id, startedAt);
    } catch (err) {
      this.log.error(`Error syncing trades for ${account.name}:`, err);
      await this.data.markSynced(account.id);
    }
  }

  /**
   * Coins held and already traded; on a full scan also every coin listed on the exchange,
   * so none is left behind. Exchanges have no "all my trades" call: each coin is one request.
   */
  private async assetsToSync(session: ExchangeSession, account: StoredExchangeAccount, balances: AssetBalance[], full: boolean): Promise<string[]> {
    const traded = await this.data.tradedAssets(account.id);
    const listed = full ? this.listedAssets(session, account.exchange) : [];
    return [...new Set([...balances.map((b) => b.asset), ...traded, ...listed])];
  }

  private listedAssets(session: ExchangeSession, exchange: string): string[] {
    try {
      return session.spotBaseAssets();
    } catch (e) {
      this.log.warn(`Could not get markets for ${exchange}, using fallback assets: ${(e as Error).message}`);
      return FALLBACK_BASE_ASSETS;
    }
  }

  /** Futures through whichever derivatives market type the exchange supports. Returns the trades fetched. */
  private async syncFutures(account: StoredExchangeAccount, assets: string[], since: number, onDelisted: DelistedHandler): Promise<number> {
    for (const type of DERIVATIVES_TYPES) {
      try {
        const session = this.connector.open(account, type);
        await session.loadMarkets();
        const trades = await session.trades(assets, since, 'future', onDelisted);
        return trades.length > 0 ? await this.store(account, trades) : 0;
      } catch (err) {
        if (type === 'swap') this.log.debug(`Futures trades not available for ${account.exchange} (${account.name}): ${(err as Error).message}`);
      }
    }
    return 0;
  }

  /** Returns how many trades were fetched (stored or already known). */
  private async store(account: StoredExchangeAccount, trades: FetchedTrade[]): Promise<number> {
    if (trades.length === 0) return 0;
    try {
      await this.data.addTrades(account.id, trades);
      this.log.log(`Synced ${trades.length} ${trades[0].marketType} trades from ${account.name}`);
    } catch (err) {
      if (!(err instanceof AccountRemovedError)) throw err;
      this.removedDuringSync(account);
    }
    return trades.length;
  }

  private async markDelisted(symbol: string, exchangeId: string, marketType: string): Promise<void> {
    try {
      await this.data.markDelisted(exchangeId.toLowerCase(), symbol, marketType);
      this.log.debug(`Marked ${symbol} as delisted on ${exchangeId} (${marketType})`);
    } catch (e) {
      this.log.warn(`Failed to record delisted symbol ${symbol}:`, e);
    }
  }

  private removedDuringSync(account: StoredExchangeAccount): null {
    this.log.warn(`Account ${account.name} (${account.exchange}) was removed during sync, aborting`);
    return null;
  }
}

function cannotConnect(exchange: string, err: unknown, log: Logger): Error {
  const message = err instanceof Error ? err.message : String(err);
  log.error(`Failed to load markets for ${exchange}:`, err);
  return new Error(`Cannot connect to ${exchange}: ${message || 'market data unavailable'}`);
}
