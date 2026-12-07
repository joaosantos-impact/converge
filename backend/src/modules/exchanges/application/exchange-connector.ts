import { Injectable } from '@nestjs/common';
import type { ExchangeCredentials, StoredExchangeAccount } from '../domain/exchange-account';
import { CredentialCipher } from './ports/credential-cipher';
import { ClientMarketType, ExchangeGateway, ExchangeSession } from './ports/exchange-gateway';

type StoredCredentials = Pick<StoredExchangeAccount, 'exchange' | 'apiKey' | 'apiSecret' | 'apiPassphrase'>;

/** Opens exchange sessions for stored accounts (decrypting their credentials). */
@Injectable()
export class ExchangeConnector {
  constructor(
    private readonly gateway: ExchangeGateway,
    private readonly cipher: CredentialCipher,
  ) {}

  open(account: StoredCredentials, marketType: ClientMarketType = 'spot'): ExchangeSession {
    return this.gateway.open(this.decrypt(account), marketType);
  }

  decrypt(account: StoredCredentials): ExchangeCredentials {
    return {
      exchange: account.exchange,
      apiKey: this.cipher.decrypt(account.apiKey),
      apiSecret: this.cipher.decrypt(account.apiSecret),
      apiPassphrase: account.apiPassphrase ? this.cipher.decrypt(account.apiPassphrase) : null,
    };
  }
}
