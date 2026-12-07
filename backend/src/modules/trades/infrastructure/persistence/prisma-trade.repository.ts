import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../../../shared/database/prisma.service';
import { AssetTrade, TradeCriteria, TradeRepository } from '../../application/ports/trade.repository';
import { delistedKey, StoredTrade } from '../../domain/trade';

const TRADE_FIELDS = {
  id: true, exchangeAccountId: true, symbol: true, side: true, type: true, marketType: true,
  price: true, amount: true, cost: true, fee: true, feeCurrency: true, timestamp: true,
} as const;

@Injectable()
export class PrismaTradeRepository extends TradeRepository {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  accountsOf(userId: string) {
    return this.prisma.exchangeAccount.findMany({ where: { userId }, select: { id: true, exchange: true } });
  }

  async delistedKeys(exchanges: string[]): Promise<Set<string>> {
    const rows = await this.prisma.delistedSymbol.findMany({
      where: { exchange: { in: exchanges } },
      select: { exchange: true, symbol: true, marketType: true },
    });
    return new Set(rows.map((d) => delistedKey(d.exchange, d.symbol, d.marketType)));
  }

  count(criteria: TradeCriteria): Promise<number> {
    return this.prisma.trade.count({ where: toWhere(criteria) });
  }

  find(criteria: TradeCriteria, limit: number): Promise<StoredTrade[]> {
    return this.prisma.trade.findMany({ where: toWhere(criteria), select: TRADE_FIELDS, orderBy: { timestamp: 'asc' }, take: limit });
  }

  async positionValue(accountIds: string[], assets: string[]): Promise<number> {
    if (assets.length === 0) return 0;
    const balances = await this.prisma.balance.findMany({
      where: { exchangeAccountId: { in: accountIds }, asset: { in: assets }, total: { gt: 0 } },
      select: { usdValue: true },
    });
    return balances.reduce((sum, b) => sum + b.usdValue, 0);
  }

  spotTradesOf(accountIds: string[], asset: string): Promise<AssetTrade[]> {
    return this.prisma.trade.findMany({
      where: toWhere({ accountIds, asset, marketType: 'spot' }),
      select: { symbol: true, side: true, amount: true, cost: true, fee: true, feeCurrency: true, price: true },
      orderBy: { timestamp: 'asc' }, // buildPriceMap takes the latest price per asset
    });
  }
}

function toWhere(c: TradeCriteria): Prisma.TradeWhereInput {
  const where: Prisma.TradeWhereInput = { exchangeAccountId: { in: c.accountIds } };
  if (c.since || c.until) where.timestamp = { ...(c.since && { gte: c.since }), ...(c.until && { lt: c.until }) };
  if (c.asset) where.OR = [{ symbol: { startsWith: `${c.asset}/` } }, { symbol: { equals: c.asset } }];
  if (c.marketType) where.marketType = c.marketType;
  return where;
}
