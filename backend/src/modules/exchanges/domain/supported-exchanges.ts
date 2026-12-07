export type SupportedExchange = 'binance' | 'bybit' | 'mexc' | 'kraken' | 'okx' | 'kucoin' | 'coinbase';

export const SUPPORTED_EXCHANGES: { id: SupportedExchange; name: string; icon: string }[] = [
  { id: 'binance', name: 'Binance', icon: '🟡' },
  { id: 'bybit', name: 'Bybit', icon: '🟠' },
  { id: 'mexc', name: 'MEXC', icon: '🔵' },
  { id: 'kraken', name: 'Kraken', icon: '🟣' },
  { id: 'okx', name: 'OKX', icon: '⚫' },
  { id: 'kucoin', name: 'KuCoin', icon: '🟢' },
  { id: 'coinbase', name: 'Coinbase', icon: '🔵' },
];

export const EXCHANGE_IDS = SUPPORTED_EXCHANGES.map((e) => e.id) as [SupportedExchange, ...SupportedExchange[]];

/** Exchanges that need an API passphrase as well as key and secret. */
export function requiresPassphrase(exchange: string): boolean {
  return exchange === 'okx' || exchange === 'kucoin';
}

export function exchangeName(id: string): string {
  return SUPPORTED_EXCHANGES.find((e) => e.id === id)?.name ?? id;
}
