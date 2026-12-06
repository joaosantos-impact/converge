import { Module } from '@nestjs/common';
import { AuthService } from './auth.service';
import { AuthController } from './auth.controller';
import { AuthGuard } from './auth.guard';
import { DeleteAccountController } from './delete-account.controller';
import { OnboardingController } from './onboarding.controller';

@Module({
  // AuthController has a catch-all route (`api/auth/*path`) that forwards to Better Auth.
  // It MUST be registered last, otherwise it shadows the specific /api/auth/* routes above it
  // (e.g. DELETE /api/auth/delete-account would 404). Password changes are handled by
  // Better Auth's own POST /api/auth/change-password endpoint.
  controllers: [DeleteAccountController, OnboardingController, AuthController],
  providers: [AuthService, AuthGuard],
  exports: [AuthService, AuthGuard],
})
export class AuthModule {}
