import { Controller, Get, Patch, UseGuards } from '@nestjs/common';
import { CurrentUser } from '../../../../shared/http/current-user.decorator';
import { UserAccountRepository } from '../../application/ports/user-account.repository';
import { AuthGuard } from './auth.guard';

@Controller('api/user')
@UseGuards(AuthGuard)
export class OnboardingController {
  constructor(private readonly users: UserAccountRepository) {}

  @Get()
  async current(@CurrentUser() user: { id: string }) {
    return (await this.users.profile(user.id)) ?? { onboardingCompleted: false };
  }

  @Patch('onboarding-completed')
  async completeOnboarding(@CurrentUser() user: { id: string }) {
    await this.users.completeOnboarding(user.id);
    return { ok: true };
  }
}
