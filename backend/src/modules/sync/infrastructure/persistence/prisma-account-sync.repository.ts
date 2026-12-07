import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../../shared/database/prisma.service';
import type { FetchedTrade } from '../../../exchanges/application/ports/exchange-gateway';
import type { StoredExchangeAccount } from '../../../exchanges/domain/exchange-account';
import { AccountRemovedError, AccountSyncRepository, ValuedBalance } from '../../application/ports/account-sync.repository';

const BALANCE_CHUNK = 15;
/** Trades per INSERT: one round trip per batch instead of one per trade. */
const TRADE_BATCH = 1000;
/** Postgres foreign-key violation, as Prisma reports it. */
const FOREIGN_KEY_VIOLATION = 'P2003';

@Injectable()
export class PrismaAccountSyncRepository extends AccountSyncRepository {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  async exists(accountId: string): Promise<boolean> {
    return !!(await this.prisma.exchangeAccount.findUnique({ where: { id: accountId }, select: { id: true } }));
  }

  activeAccounts(userId: string): Promise<StoredExchangeAccount[]> {
    return this.prisma.exchangeAccount.findMany({ where: { userId, isActive: true } });
  }

  async usersWithActiveAccounts(): Promise<string[]> {
    const rows = await this.prisma.exchangeAccount.findMany({ where: { isActive: true }, select: { userId: true }, distinct: ['userId'] });
    return rows.map((r) => r.userId);
  }

  async replaceBalances(accountId: string, balances: ValuedBalance[]): Promise<void> {
    await this.guard(accountId, async () => {
      await inChunks(balances, BALANCE_CHUNK, (b) => this.upsertBalance(accountId, b));
      await this.prisma.balance.deleteMany({ where: { exchangeAccountId: accountId, asset: { notIn: balances.map((b) => b.asset) } } });
    });
  }

  async lastTradeAt(accountId: string): Promise<Date | null> {
    const last = await this.prisma.trade.findFirst({ where: { exchangeAccountId: accountId }, orderBy: { timestamp: 'desc' }, select: { timestamp: true } });
    return last?.timestamp ?? null;
  }

  async tradedAssets(accountId: string): Promise<string[]> {
    const rows = await this.prisma.trade.findMany({ where: { exchangeAccountId: accountId }, select: { symbol: true }, distinct: ['symbol'] });
    return rows.map((t) => t.symbol.split('/')[0]?.split(':')[0] || t.symbol.split('/')[0]).filter(Boolean);
  }

  async addTrades(accountId: string, trades: FetchedTrade[]): Promise<void> {
    await this.guard(accountId, () => inBatches(trades, TRADE_BATCH, (batch) => this.insertTrades(accountId, batch)));
  }

  async markDelisted(exchange: string, symbol: string, marketType: string): Promise<void> {
    await this.prisma.delistedSymbol.upsert({
      where: { exchange_symbol_marketType: { exchange, symbol, marketType } },
      update: {},
      create: { exchange, symbol, marketType },
    });
  }

  /** updateMany: the account may have been deleted while syncing. */
  async markSynced(accountId: string, tradeCount?: number): Promise<void> {
    await this.prisma.exchangeAccount.updateMany({
      where: { id: accountId },
      data: { lastSyncAt: new Date(), ...(tradeCount !== undefined && { lastSyncTradeCount: tradeCount }) },
    });
  }

  async totalValue(userId: string): Promise<number> {
    const balances = await this.prisma.balance.findMany({ where: { exchangeAccount: { userId } }, select: { usdValue: true } });
    return balances.reduce((sum, b) => sum + b.usdValue, 0);
  }

  private upsertBalance(accountId: string, b: ValuedBalance) {
    const data = { free: b.free, locked: b.locked, total: b.total, usdValue: b.usdValue };
    return this.prisma.balance.upsert({
      where: { exchangeAccountId_asset: { exchangeAccountId: accountId, asset: b.asset } },
      update: data,
      create: { exchangeAccountId: accountId, asset: b.asset, ...data },
    });
  }

  /** Known trades (same account, exchange id and market) are skipped by the unique key. */
  private insertTrades(accountId: string, trades: FetchedTrade[]) {
    return this.prisma.trade.createMany({
      skipDuplicates: true,
      data: trades.map((t) => ({
        exchangeAccountId: accountId, exchangeTradeId: t.id, marketType: t.marketType, symbol: t.symbol, side: t.side, type: t.type,
        price: t.price, amount: t.amount, cost: t.cost, fee: t.fee, feeCurrency: t.feeCurrency, timestamp: t.timestamp,
      })),
    });
  }

  /** Turns a foreign-key failure on a deleted account into AccountRemovedError. */
  private async guard(accountId: string, write: () => Promise<void>): Promise<void> {
    try {
      await write();
    } catch (err) {
      if ((err as { code?: string })?.code === FOREIGN_KEY_VIOLATION && !(await this.exists(accountId))) throw new AccountRemovedError(accountId);
      throw err;
    }
  }
}

async function inChunks<T>(items: T[], size: number, write: (item: T) => Promise<unknown>): Promise<void> {
  for (let i = 0; i < items.length; i += size) await Promise.all(items.slice(i, i + size).map(write));
}

async function inBatches<T>(items: T[], size: number, write: (batch: T[]) => Promise<unknown>): Promise<void> {
  for (let i = 0; i < items.length; i += size) await write(items.slice(i, i + size));
}
