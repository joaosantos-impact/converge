import { BadRequestException, Controller, Get, Header, Param, Query, UseGuards } from '@nestjs/common';
import { z } from 'zod';
import { CurrentUser } from '../../../../shared/http/current-user.decorator';
import { AuthGuard } from '../../../auth/presentation/http/auth.guard';
import { PortfolioService } from '../../application/portfolio.service';
import { HISTORY_RANGES } from '../../domain/history-range';

const rangeSchema = z.enum(HISTORY_RANGES).default('7d');

@Controller('api/portfolio')
@UseGuards(AuthGuard)
export class PortfolioController {
  constructor(private readonly portfolio: PortfolioService) {}

  @Get()
  @Header('Cache-Control', 'private, max-age=30, stale-while-revalidate=60')
  overview(
    @CurrentUser() user: { id: string },
    @Query('page') page?: string,
    @Query('perPage') perPage?: string,
    @Query('search') search?: string,
  ) {
    return this.portfolio.overview(user.id, {
      page: Math.max(1, parseInt(page ?? '') || 1),
      perPage: Math.min(100, Math.max(1, parseInt(perPage ?? '') || 20)),
      search: (search || '').trim().toLowerCase(),
    });
  }

  /** P&L of one asset: sells + current value - buys. */
  @Get('asset/:asset')
  @Header('Cache-Control', 'private, max-age=30, stale-while-revalidate=60')
  asset(@CurrentUser() user: { id: string }, @Param('asset') asset: string) {
    const symbol = (asset || '').trim().toUpperCase();
    if (!symbol) throw new BadRequestException('Asset inválido');
    return this.portfolio.asset(user.id, symbol);
  }

  @Get('history')
  @Header('Cache-Control', 'private, max-age=60, stale-while-revalidate=120')
  history(@CurrentUser() user: { id: string }, @Query('range') range?: string) {
    const parsed = rangeSchema.safeParse(range || '7d');
    if (!parsed.success) throw new BadRequestException('Parâmetro de range inválido');
    return this.portfolio.history(user.id, parsed.data);
  }
}
