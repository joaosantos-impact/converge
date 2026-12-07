import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { AuthGuard } from '../../../auth/presentation/http/auth.guard';
import { CurrentUser } from '../../../../shared/http/current-user.decorator';
import { TradesService } from '../../application/trades.service';
import { parseTradeListQuery, TradeListParams } from './trade-list.query';

@Controller('api/trades')
@UseGuards(AuthGuard)
export class TradesController {
  constructor(private readonly trades: TradesService) {}

  @Get()
  @Throttle({ default: { limit: 30, ttl: 60000 } })
  list(@CurrentUser() user: { id: string }, @Query() params: TradeListParams) {
    return this.trades.list(user.id, parseTradeListQuery(params));
  }
}
