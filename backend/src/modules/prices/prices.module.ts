import { Module } from '@nestjs/common';
import { KlineSource } from './application/ports/kline-source';
import { PriceHistoryService } from './application/price-history.service';
import { BinanceKlineSource } from './infrastructure/binance/binance-kline.source';
import { PricesController } from './presentation/http/prices.controller';

@Module({
  controllers: [PricesController],
  providers: [{ provide: KlineSource, useClass: BinanceKlineSource }, PriceHistoryService],
})
export class PricesModule {}
