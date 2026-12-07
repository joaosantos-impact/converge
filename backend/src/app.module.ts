import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { ScheduleModule } from '@nestjs/schedule';
import { ThrottlerModule } from '@nestjs/throttler';
import * as path from 'path';
import { PrismaModule } from './shared/database/prisma.module';
import { AuthModule } from './modules/auth/auth.module';
import { SyncModule } from './modules/sync/sync.module';
import { ExchangesCoreModule } from './modules/exchanges/exchanges-core.module';
import { ExchangesModule } from './modules/exchanges/exchanges.module';
import { PortfolioModule } from './modules/portfolio/portfolio.module';
import { TradesModule } from './modules/trades/trades.module';
import { PricesModule } from './modules/prices/prices.module';
import { MarketDataModule } from './modules/market-data/market-data.module';
import { MetricsModule } from './modules/metrics/metrics.module';
import { MessagingModule } from './shared/messaging/messaging.module';
import { RedisModule } from './shared/redis/redis.module';
import { HealthController } from './shared/health/health.controller';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: [
        path.resolve(process.cwd(), '.env'),
        path.resolve(process.cwd(), '..', '.env'),
      ],
    }),
    ScheduleModule.forRoot(),
    ThrottlerModule.forRoot([{
      ttl: 60000,
      limit: 100,
    }]),
    PrismaModule,
    RedisModule,
    MessagingModule,
    AuthModule,
    ExchangesCoreModule,
    SyncModule.forRoot(),
    ExchangesModule,
    PortfolioModule,
    TradesModule,
    PricesModule,
    MarketDataModule,
    MetricsModule,
  ],
  controllers: [HealthController],
})
export class AppModule {}
