import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { TradesModule } from '../trades/trades.module';
import { PortfolioService } from './application/portfolio.service';
import { PortfolioRepository } from './application/ports/portfolio.repository';
import { PrismaPortfolioRepository } from './infrastructure/persistence/prisma-portfolio.repository';
import { PortfolioController } from './presentation/http/portfolio.controller';

@Module({
  imports: [AuthModule, TradesModule],
  controllers: [PortfolioController],
  providers: [{ provide: PortfolioRepository, useClass: PrismaPortfolioRepository }, PortfolioService],
})
export class PortfolioModule {}
