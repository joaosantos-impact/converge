import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../../shared/database/prisma.service';
import { SyncLogRepository } from '../../application/ports/sync-log.repository';
import type { SyncLogEntry } from '../../domain/sync-policy';

@Injectable()
export class PrismaSyncLogRepository extends SyncLogRepository {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  latest(userId: string): Promise<SyncLogEntry | null> {
    return this.prisma.syncLog.findFirst({ where: { userId }, orderBy: { startedAt: 'desc' } });
  }

  async start(userId: string): Promise<string> {
    return (await this.prisma.syncLog.create({ data: { userId, status: 'running' } })).id;
  }

  async complete(id: string, synced: number, failed: number): Promise<void> {
    await this.prisma.syncLog.update({ where: { id }, data: { status: 'completed', finishedAt: new Date(), synced, failed } });
  }

  fail(id: string): Promise<SyncLogEntry> {
    return this.prisma.syncLog.update({ where: { id }, data: { status: 'failed', finishedAt: new Date(), synced: 0, failed: 1 } });
  }

  async record(userId: string, synced: number, failed: number): Promise<void> {
    await this.prisma.syncLog.create({ data: { userId, status: 'completed', finishedAt: new Date(), synced, failed } });
  }

  async trim(userId: string, keep: number): Promise<void> {
    const old = await this.prisma.syncLog.findMany({ where: { userId }, orderBy: { startedAt: 'desc' }, skip: keep, select: { id: true } });
    if (old.length > 0) await this.prisma.syncLog.deleteMany({ where: { id: { in: old.map((l) => l.id) } } });
  }

  async usersWithLogs(): Promise<string[]> {
    const rows = await this.prisma.syncLog.findMany({ select: { userId: true }, distinct: ['userId'] });
    return rows.map((r) => r.userId);
  }
}
