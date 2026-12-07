import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../../shared/database/prisma.service';
import { UserAccountRepository, UserProfile } from '../../application/ports/user-account.repository';

/** The default 5 s is too short for users with many trades on Neon. */
const ERASE_TIMEOUT_MS = 30_000;

@Injectable()
export class PrismaUserAccountRepository extends UserAccountRepository {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  profile(userId: string): Promise<UserProfile | null> {
    return this.prisma.user.findUnique({ where: { id: userId }, select: { id: true, name: true, email: true, onboardingCompleted: true } });
  }

  async completeOnboarding(userId: string): Promise<void> {
    await this.prisma.user.update({ where: { id: userId }, data: { onboardingCompleted: true } });
  }

  async erase(userId: string): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      await tx.trade.deleteMany({ where: { exchangeAccount: { userId } } });
      await tx.balance.deleteMany({ where: { exchangeAccount: { userId } } });
      await tx.exchangeAccount.deleteMany({ where: { userId } });
      await tx.portfolioSnapshot.deleteMany({ where: { userId } });
      await tx.syncLog.deleteMany({ where: { userId } });
      await tx.session.deleteMany({ where: { userId } });
      await tx.account.deleteMany({ where: { userId } });
      await tx.user.delete({ where: { id: userId } });
    }, { timeout: ERASE_TIMEOUT_MS });
  }
}
