import { Module } from '@nestjs/common';
import { KlineSource } from './application/ports/kline-source';
import { PriceHistoryService } from './application/price-history.service';
import { CoinMarketsService } from './application/coin-markets.service';
import { CoinMarketSource } from './application/ports/coin-market-source';
import { CoinGeckoMarketSource } from './infrastructure/coingecko/coingecko-market.source';
import { BinanceKlineSource } from './infrastructure/binance/binance-kline.source';
import { PricesController } from './presentation/http/prices.controller';

@Module({
  controllers: [PricesController],
  providers: [{ provide: KlineSource, useClass: BinanceKlineSource }, { provide: CoinMarketSource, useClass: CoinGeckoMarketSource }, PriceHistoryService, CoinMarketsService],
})
export class PricesModule {}
