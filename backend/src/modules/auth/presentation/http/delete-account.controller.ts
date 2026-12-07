import { Controller, Delete, InternalServerErrorException, Logger, UseGuards } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { CurrentUser } from '../../../../shared/http/current-user.decorator';
import { UserAccountRepository } from '../../application/ports/user-account.repository';
import { AuthGuard } from './auth.guard';

@Controller('api/auth')
export class DeleteAccountController {
  private readonly log = new Logger(DeleteAccountController.name);

  constructor(private readonly users: UserAccountRepository) {}

  /** Deletes the user and all their data. */
  @Delete('delete-account')
  @UseGuards(AuthGuard)
  @Throttle({ default: { limit: 3, ttl: 3600000 } })
  async deleteAccount(@CurrentUser() user: { id: string }) {
    try {
      await this.users.erase(user.id);
      return { success: true };
    } catch (error) {
      this.log.error('Error deleting account:', error);
      throw new InternalServerErrorException('Erro ao eliminar conta');
    }
  }
}
