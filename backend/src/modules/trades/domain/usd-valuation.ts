/** Quotes whose trade cost is taken as USD (EUR included, as an approximation). */
const USD_QUOTES = ['USDT', 'USD', 'USDC', 'BUSD', 'DAI', 'TUSD', 'EUR'];
const STABLECOINS = new Set(['USDT', 'USD', 'USDC', 'BUSD', 'DAI', 'TUSD', 'FDUSD', 'USDP', 'FRAX', 'EUR']);

interface PricedTrade {
  symbol: string;
  price: number;
}

interface FeeTrade extends PricedTrade {
  fee: number | null;
  feeCurrency: string | null;
}

export function isCostInUsd(symbol: string): boolean {
  const quote = symbol.split('/')[1];
  return quote ? USD_QUOTES.includes(quote.toUpperCase()) : false;
}

export function isUsdSpot(trade: { symbol: string; marketType: string }): boolean {
  return trade.marketType === 'spot' && isCostInUsd(trade.symbol);
}

/** Asset -> USD price from stablecoin-quoted trades (the most recent price per asset). */
export function buildPriceMap(trades: PricedTrade[]): Map<string, number> {
  const prices = new Map<string, number>();
  for (const t of [...trades].reverse()) {
    const [base, quotePart] = t.symbol.split('/');
    const asset = base?.toUpperCase();
    const quote = quotePart?.split(':')[0]?.toUpperCase();
    if (asset && quote && STABLECOINS.has(quote) && !prices.has(asset)) prices.set(asset, t.price);
  }
  return prices;
}

/** A trade's fee in USD; the fee can be in a stablecoin, the base asset or another coin (BNB, PEPE...). */
export function feeInUsd(trade: FeeTrade, prices: Map<string, number>): number {
  const fee = trade.fee ?? 0;
  if (!fee || fee <= 0) return 0;
  const currency = (trade.feeCurrency ?? 'USDT').toUpperCase() || 'USDT';
  if (STABLECOINS.has(currency)) return fee;
  const price = prices.get(currency);
  if (price != null) return fee * price;
  return trade.symbol.split('/')[0]?.toUpperCase() === currency ? fee * trade.price : 0;
}
