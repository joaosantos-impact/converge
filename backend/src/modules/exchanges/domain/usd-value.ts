const USD_STABLECOINS = ['USDT', 'USDC', 'USD', 'BUSD', 'DAI', 'TUSD', 'FDUSD'];

/** USD value of an amount from the exchange's last prices: direct USD pairs, else via BTC or ETH. 0 when unknown. */
export function usdValue(tickers: Map<string, number>, asset: string, amount: number): number {
  if (amount === 0) return 0;
  if (USD_STABLECOINS.includes(asset)) return amount;
  const direct = tickers.get(`${asset}/USDT`) || tickers.get(`${asset}/USDC`);
  if (direct) return direct * amount;
  for (const bridge of ['BTC', 'ETH']) {
    const inBridge = tickers.get(`${asset}/${bridge}`);
    const bridgeUsd = tickers.get(`${bridge}/USDT`);
    if (inBridge && bridgeUsd) return inBridge * bridgeUsd * amount;
  }
  return 0;
}
