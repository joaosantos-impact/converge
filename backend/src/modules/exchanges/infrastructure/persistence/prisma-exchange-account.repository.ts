import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../../shared/database/prisma.service';
import { ExchangeAccountChanges, ExchangeAccountRepository, NewExchangeAccount } from '../../application/ports/exchange-account.repository';
import type { ExchangeAccountSummary, StoredExchangeAccount } from '../../domain/exchange-account';

const MAX_ACCOUNTS = 50;

@Injectable()
export class PrismaExchangeAccountRepository extends ExchangeAccountRepository {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  list(userId: string): Promise<ExchangeAccountSummary[]> {
    return this.prisma.exchangeAccount.findMany({
      where: { userId },
      select: { id: true, name: true, exchange: true, isActive: true, lastSyncAt: true, lastSyncTradeCount: true, createdAt: true, updatedAt: true, apiKey: true },
      orderBy: { createdAt: 'desc' },
      take: MAX_ACCOUNTS,
    });
  }

  find(userId: string, id: string): Promise<StoredExchangeAccount | null> {
    return this.prisma.exchangeAccount.findFirst({ where: { id, userId } });
  }

  create(account: NewExchangeAccount): Promise<StoredExchangeAccount> {
    return this.prisma.exchangeAccount.create({ data: account });
  }

  update(id: string, changes: ExchangeAccountChanges): Promise<StoredExchangeAccount> {
    return this.prisma.exchangeAccount.update({ where: { id }, data: changes });
  }

  async delete(id: string): Promise<void> {
    await this.prisma.exchangeAccount.delete({ where: { id } });
  }
}
