export type IntegrationType = 'exchange';

export interface Integration {
  id: string;
  name: string;
  type: IntegrationType;
  color: string;       // brand color for avatar
  letter: string;      // letter to display in avatar
  requiresApiKey: boolean;
  requiresApiSecret: boolean;
  requiresPassphrase: boolean;
  requiresAddress: boolean;
  docsUrl?: string;
  description: string;
}

export const INTEGRATIONS: Integration[] = [
  {
    id: 'binance', name: 'Binance', type: 'exchange',
    color: '#F0B90B', letter: 'B',
    requiresApiKey: true, requiresApiSecret: true, requiresPassphrase: false, requiresAddress: false,
    docsUrl: 'https://www.binance.com/en/support/faq/how-to-create-api-keys-on-binance-360002502072',
    description: 'Maior exchange de crypto do mundo',
  },
  {
    id: 'coinbase', name: 'Coinbase', type: 'exchange',
    color: '#0052FF', letter: 'C',
    requiresApiKey: true, requiresApiSecret: true, requiresPassphrase: false, requiresAddress: false,
    docsUrl: 'https://help.coinbase.com/en/exchange/managing-my-account/how-to-create-an-api-key',
    description: 'Exchange regulada nos EUA',
  },
  {
    id: 'kraken', name: 'Kraken', type: 'exchange',
    color: '#5741D9', letter: 'K',
    requiresApiKey: true, requiresApiSecret: true, requiresPassphrase: false, requiresAddress: false,
    docsUrl: 'https://support.kraken.com/hc/en-us/articles/360000919966-How-to-generate-an-API-key-pair',
    description: 'Exchange europeia de referência',
  },
  {
    id: 'bybit', name: 'Bybit', type: 'exchange',
    color: '#F7A600', letter: 'By',
    requiresApiKey: true, requiresApiSecret: true, requiresPassphrase: false, requiresAddress: false,
    docsUrl: 'https://www.bybit.com/en-US/help-center/bybitHC_Article?id=000001923',
    description: 'Exchange de derivativos e spot',
  },
  {
    id: 'okx', name: 'OKX', type: 'exchange',
    color: '#000000', letter: 'O',
    requiresApiKey: true, requiresApiSecret: true, requiresPassphrase: true, requiresAddress: false,
    docsUrl: 'https://www.okx.com/help/how-do-i-create-an-api-key',
    description: 'Exchange global de crypto',
  },
  {
    id: 'kucoin', name: 'KuCoin', type: 'exchange',
    color: '#23AF91', letter: 'Ku',
    requiresApiKey: true, requiresApiSecret: true, requiresPassphrase: true, requiresAddress: false,
    docsUrl: 'https://www.kucoin.com/support/360015102174',
    description: 'Exchange popular de altcoins',
  },
  {
    id: 'mexc', name: 'MEXC', type: 'exchange',
    color: '#2EBD85', letter: 'M',
    requiresApiKey: true, requiresApiSecret: true, requiresPassphrase: false, requiresAddress: false,
    docsUrl: 'https://www.mexc.com/support/articles/360055933652',
    description: 'Exchange de altcoins e memecoins',
  },
];

/** Exchanges supported by the backend (sync, API). Must match backend SUPPORTED_EXCHANGES. */

export const EXCHANGE_INTEGRATIONS = INTEGRATIONS;

export function getIntegrationById(id: string): Integration | undefined {
  return INTEGRATIONS.find(i => i.id === id);
}

