/** Pure helpers over CCXT's `exchange.markets` dictionary. */

export interface CcxtMarket {
  base?: string;
  quote?: string;
  symbol?: string;
  future?: boolean;
  swap?: boolean;
}

const STABLECOINS = new Set(['USDT', 'USDC', 'USD', 'BUSD', 'DAI', 'TUSD', 'FDUSD', 'EUR']);
const QUOTES = ['USDT', 'USDC', 'USD', 'BTC', 'ETH', 'EUR'];

/** BUSD is a Binance-only stablecoin. */
function quotesFor(binance: boolean): string[] {
  return binance ? [...QUOTES, 'BUSD'] : QUOTES;
}

export function isBinance(client: { id?: string; name?: string } | undefined): boolean {
  return (client?.id || client?.name || '').toLowerCase().startsWith('binance');
}

/** Non-stable base assets traded against a common quote (keeps the sync to a feasible number of symbols). */
export function baseAssets(markets: Record<string, CcxtMarket>, marketType: 'spot' | 'future', binance: boolean): string[] {
  const quotes = new Set(quotesFor(binance));
  const assets = new Set<string>();
  for (const market of Object.values(markets)) {
    if (!market?.base || STABLECOINS.has(market.base)) continue;
    const derivative = market.future === true || market.swap === true;
    if (derivative !== (marketType === 'future')) continue;
    const quote = market.quote || market.symbol?.split('/')?.[1]?.split(':')?.[0];
    if (quote && quotes.has(quote)) assets.add(market.base);
  }
  return [...assets];
}

/** Symbols to fetch trades for. Spot: "BTC/USDT". Futures: perpetual "BTC/USDT:USDT", else "BTC/USDT". */
export function symbolsFor(markets: Record<string, CcxtMarket>, assets: string[], marketType: 'spot' | 'future', binance: boolean): string[] {
  const symbols: string[] = [];
  for (const asset of assets) {
    if (STABLECOINS.has(asset)) continue;
    for (const quote of quotesFor(binance)) {
      if (asset === quote) continue;
      const symbol = marketType === 'spot' ? `${asset}/${quote}` : pickFuturesSymbol(markets, asset, quote);
      if (symbol && markets[symbol]) symbols.push(symbol);
    }
  }
  return symbols;
}

function pickFuturesSymbol(markets: Record<string, CcxtMarket>, asset: string, quote: string): string | null {
  const perpetual = `${asset}/${quote}:${quote}`;
  if (markets[perpetual]) return perpetual;
  const plain = `${asset}/${quote}`;
  return markets[plain] ? plain : null;
}
