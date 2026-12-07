import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../../shared/database/prisma.service';
import { SnapshotRepository } from '../../application/ports/snapshot.repository';
import type { SnapshotRef } from '../../domain/snapshot-thinning';

@Injectable()
export class PrismaSnapshotRepository extends SnapshotRepository {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  async valueAt(userId: string, at: Date): Promise<number | null> {
    const snapshot = await this.prisma.portfolioSnapshot.findFirst({
      where: { userId, timestamp: { lte: at } },
      orderBy: { timestamp: 'desc' },
      select: { totalUsdValue: true },
    });
    return snapshot?.totalUsdValue ?? null;
  }

  async create(userId: string, totalUsdValue: number, totalPnl: number, totalPnlPercent: number): Promise<void> {
    await this.prisma.portfolioSnapshot.create({ data: { userId, totalUsdValue, totalPnl, totalPnlPercent } });
  }

  olderThan(cutoff: Date): Promise<SnapshotRef[]> {
    return this.prisma.portfolioSnapshot.findMany({
      where: { timestamp: { lt: cutoff } },
      orderBy: { timestamp: 'asc' },
      select: { id: true, userId: true, timestamp: true },
    });
  }

  async delete(ids: string[]): Promise<void> {
    await this.prisma.portfolioSnapshot.deleteMany({ where: { id: { in: ids } } });
  }
}
