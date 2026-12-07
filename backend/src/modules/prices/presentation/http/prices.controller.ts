import { BadGatewayException, BadRequestException, Controller, Get, Header, InternalServerErrorException, Logger, Query } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { z } from 'zod';
import { KlineSourceError } from '../../application/ports/kline-source';
import { PriceHistoryService } from '../../application/price-history.service';

const MAX_DAYS = 2555; // ~7 years (Binance spot BTCUSDT starts in 2017)

const querySchema = z.object({
  symbol: z.string().min(1).max(10).default('BTC'),
  interval: z.enum(['1h', '4h', '1d', '1w']).default('1d'),
  days: z.coerce.number().int().min(1).max(MAX_DAYS).default(90),
});

@Controller('api/prices')
export class PricesController {
  private readonly log = new Logger(PricesController.name);

  constructor(private readonly prices: PriceHistoryService) {}

  @Get('history')
  @Throttle({ default: { limit: 60, ttl: 60000 } })
  @Header('Cache-Control', 'public, s-maxage=300, stale-while-revalidate=600')
  async history(@Query('symbol') symbol?: string, @Query('interval') interval?: string, @Query('days') days?: string) {
    const parsed = querySchema.safeParse({ symbol: symbol || undefined, interval: interval || undefined, days: days || undefined });
    if (!parsed.success) throw new BadRequestException(parsed.error.issues[0]?.message || 'Parâmetros inválidos');
    try {
      return await this.prices.history(parsed.data.symbol, parsed.data.interval, parsed.data.days);
    } catch (error) {
      if (error instanceof KlineSourceError) throw new BadGatewayException('Erro ao obter dados da Binance');
      this.log.error('Error fetching price history:', error);
      throw new InternalServerErrorException('Erro ao obter histórico de preços');
    }
  }
}
