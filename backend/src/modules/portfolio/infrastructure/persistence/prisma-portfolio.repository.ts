import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../../shared/database/prisma.service';
import { PortfolioRepository, SnapshotPoint } from '../../application/ports/portfolio.repository';
import type { AccountBalance } from '../../domain/holdings';

@Injectable()
export class PrismaPortfolioRepository extends PortfolioRepository {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  /** Null when the user has no active account. */
  async balances(userId: string, asset?: string): Promise<AccountBalance[] | null> {
    const accounts = await this.prisma.exchangeAccount.findMany({ where: { userId, isActive: true }, select: { id: true, exchange: true } });
    if (accounts.length === 0) return null;
    const exchangeOf = new Map(accounts.map((a) => [a.id, a.exchange]));
    const rows = await this.prisma.balance.findMany({
      where: { exchangeAccountId: { in: accounts.map((a) => a.id) }, ...(asset && { asset, total: { gt: 0 } }) },
      select: { asset: true, total: true, usdValue: true, exchangeAccountId: true },
    });
    return rows.map((r) => ({ asset: r.asset, total: r.total, usdValue: r.usdValue, exchange: exchangeOf.get(r.exchangeAccountId) || '' }));
  }

  async valueAt(userId: string, at: Date): Promise<number | null> {
    const snapshot = await this.prisma.portfolioSnapshot.findFirst({
      where: { userId, timestamp: { lte: at } },
      orderBy: { timestamp: 'desc' },
      select: { totalUsdValue: true },
    });
    return snapshot?.totalUsdValue ?? null;
  }

  snapshotsSince(userId: string, since: Date): Promise<SnapshotPoint[]> {
    return this.prisma.portfolioSnapshot.findMany({
      where: { userId, timestamp: { gte: since } },
      select: { totalUsdValue: true, timestamp: true },
      orderBy: { timestamp: 'asc' },
    });
  }
}
