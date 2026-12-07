import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { TradeRepository } from './application/ports/trade.repository';
import { TradesService } from './application/trades.service';
import { PrismaTradeRepository } from './infrastructure/persistence/prisma-trade.repository';
import { TradesController } from './presentation/http/trades.controller';

@Module({
  imports: [AuthModule],
  controllers: [TradesController],
  providers: [{ provide: TradeRepository, useClass: PrismaTradeRepository }, TradesService],
  exports: [TradesService],
})
export class TradesModule {}
