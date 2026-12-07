import { Module } from '@nestjs/common';
import type Redis from 'ioredis';
import { REDIS } from '../../shared/redis/redis.module';
import { KlineSource } from './application/ports/kline-source';
import { PriceHistoryService } from './application/price-history.service';
import { CoinMarketsService } from './application/coin-markets.service';
import { CoinMarketSource } from './application/ports/coin-market-source';
import { CoinGeckoMarketSource } from './infrastructure/coingecko/coingecko-market.source';
import { SharedStore } from './application/ports/shared-store';
import { MemorySharedStore, RedisSharedStore } from './infrastructure/cache/redis-shared-store';
import { BinanceKlineSource } from './infrastructure/binance/binance-kline.source';
import { PricesController } from './presentation/http/prices.controller';

@Module({
  controllers: [PricesController],
  providers: [
    { provide: KlineSource, useClass: BinanceKlineSource },
    { provide: CoinMarketSource, useClass: CoinGeckoMarketSource },
    { provide: SharedStore, useFactory: (redis: Redis | null) => (redis ? new RedisSharedStore(redis) : new MemorySharedStore()), inject: [REDIS] },
    PriceHistoryService,
    CoinMarketsService,
  ],
})
export class PricesModule {}
