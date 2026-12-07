import { Module } from '@nestjs/common';
import { ExchangeConnector } from './application/exchange-connector';
import { CredentialCipher } from './application/ports/credential-cipher';
import { ExchangeAccountRepository } from './application/ports/exchange-account.repository';
import { ExchangeGateway } from './application/ports/exchange-gateway';
import { CcxtGateway } from './infrastructure/ccxt/ccxt.gateway';
import { AesCredentialCipher } from './infrastructure/crypto/aes-credential-cipher';
import { PrismaExchangeAccountRepository } from './infrastructure/persistence/prisma-exchange-account.repository';

/**
 * Exchange access shared with the sync module. Kept apart from ExchangesModule
 * because that one needs the sync module (to start a sync after connecting).
 */
@Module({
  providers: [
    { provide: CredentialCipher, useClass: AesCredentialCipher },
    { provide: ExchangeGateway, useClass: CcxtGateway },
    { provide: ExchangeAccountRepository, useClass: PrismaExchangeAccountRepository },
    ExchangeConnector,
  ],
  exports: [CredentialCipher, ExchangeGateway, ExchangeAccountRepository, ExchangeConnector],
})
export class ExchangesCoreModule {}
