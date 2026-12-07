import { Module } from '@nestjs/common';
import { SessionReader } from './application/ports/session-reader';
import { UserAccountRepository } from './application/ports/user-account.repository';
import { BetterAuthService } from './infrastructure/better-auth/better-auth.service';
import { PrismaUserAccountRepository } from './infrastructure/persistence/prisma-user-account.repository';
import { AuthGuard } from './presentation/http/auth.guard';
import { BetterAuthController } from './presentation/http/better-auth.controller';
import { DeleteAccountController } from './presentation/http/delete-account.controller';
import { OnboardingController } from './presentation/http/onboarding.controller';

@Module({
  // BetterAuthController's catch-all (`api/auth/*path`) MUST come last, or it
  // shadows the specific /api/auth/* routes (DELETE /api/auth/delete-account would 404).
  controllers: [DeleteAccountController, OnboardingController, BetterAuthController],
  providers: [
    BetterAuthService,
    { provide: SessionReader, useExisting: BetterAuthService },
    { provide: UserAccountRepository, useClass: PrismaUserAccountRepository },
    AuthGuard,
  ],
  exports: [SessionReader, AuthGuard],
})
export class AuthModule {}
