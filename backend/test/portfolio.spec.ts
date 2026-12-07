import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { averageCostPnl } from '../src/modules/trades/domain/average-cost-pnl';
import type { StoredTrade } from '../src/modules/trades/domain/trade';
import { baseAsset } from '../src/modules/trades/domain/trade';
import { tradePage } from '../src/modules/trades/domain/trade-page';
import { cashFlows, tradingStats } from '../src/modules/trades/domain/trading-stats';
import { buildPriceMap, feeInUsd, isCostInUsd } from '../src/modules/trades/domain/usd-valuation';
import { dailyFlows } from '../src/modules/trades/domain/daily-flows';
import { parseTradeListQuery } from '../src/modules/trades/presentation/http/trade-list.query';
import { aggregateHoldings, changeSince, exchangeShares, withoutDust } from '../src/modules/portfolio/domain/holdings';
import { assetPosition } from '../src/modules/portfolio/domain/asset-position';
import { downsample, lastPerDay } from '../src/modules/portfolio/domain/lttb';
import { paginate } from '../src/modules/portfolio/domain/pagination';
import { rangeStart } from '../src/modules/portfolio/domain/history-range';

let n = 0;
const trade = (t: Partial<StoredTrade>): StoredTrade => ({
  id: `t${n++}`, exchangeAccountId: 'a', symbol: 'BTC/USDT', side: 'buy', type: 'limit', marketType: 'spot',
  price: 100, amount: 1, cost: 100, fee: 0, feeCurrency: 'USDT', timestamp: new Date(0), ...t,
});

describe('trade valuation', () => {
  it('treats stablecoin and EUR quotes as USD cost', () => {
    assert.equal(isCostInUsd('BTC/USDT'), true);
    assert.equal(isCostInUsd('PEPE/EUR'), true);
    assert.equal(isCostInUsd('SOL/BTC'), false);
    assert.equal(isCostInUsd('BTC'), false);
  });

  it('prices fees in stablecoins, known coins, or the base asset', () => {
    const prices = buildPriceMap([{ symbol: 'BNB/USDT', price: 300 }, { symbol: 'BNB/USDT', price: 310 }]);
    assert.equal(prices.get('BNB'), 310, 'latest price wins');
    assert.equal(feeInUsd({ symbol: 'BTC/USDT', price: 100, fee: 2, feeCurrency: 'USDC' }, prices), 2);
    assert.equal(feeInUsd({ symbol: 'BTC/USDT', price: 100, fee: 0.01, feeCurrency: 'BNB' }, prices), 3.1);
    assert.equal(feeInUsd({ symbol: 'BTC/USDT', price: 100, fee: 0.01, feeCurrency: 'btc' }, prices), 1);
    assert.equal(feeInUsd({ symbol: 'BTC/USDT', price: 100, fee: 5, feeCurrency: 'XYZ' }, prices), 0);
    assert.equal(feeInUsd({ symbol: 'BTC/USDT', price: 100, fee: null, feeCurrency: null }, prices), 0);
  });

  it('takes the base asset of spot and perpetual symbols', () => {
    assert.equal(baseAsset('BTC/USDT:USDT'), 'BTC');
    assert.equal(baseAsset('ETH'), 'ETH');
  });
});

describe('average-cost P&L', () => {
  it('realises P&L on sells against the running average cost, fees included', () => {
    const pnl = averageCostPnl(
      [
        trade({ side: 'buy', amount: 1, cost: 100, fee: 1 }),
        trade({ side: 'buy', amount: 1, cost: 200, fee: 1 }),
        trade({ side: 'sell', amount: 1, cost: 300, fee: 2 }),
        trade({ side: 'sell', amount: 1, cost: 50 }),
      ],
      new Map(),
    );
    assert.deepEqual(pnl[0], { pnl: null, pnlPercent: null, costBasis: null });
    assert.deepEqual(pnl[2], { pnl: 300 - 2 - 151, pnlPercent: (147 / 151) * 100, costBasis: 151 });
    assert.equal(pnl[3].pnl, 50 - 151);
  });

  it('ignores sells without a position, futures and non-USD pairs', () => {
    const pnl = averageCostPnl(
      [trade({ side: 'sell' }), trade({ marketType: 'future', side: 'sell' }), trade({ symbol: 'SOL/BTC', side: 'sell' })],
      new Map(),
    );
    assert.ok(pnl.every((p) => p.pnl === null));
  });

  it('resets the position when it is sold out', () => {
    const pnl = averageCostPnl(
      [trade({ amount: 1, cost: 100 }), trade({ side: 'sell', amount: 1, cost: 120 }), trade({ amount: 1, cost: 300 }), trade({ side: 'sell', amount: 1, cost: 300 })],
      new Map(),
    );
    assert.equal(pnl[1].pnl, 20);
    assert.equal(pnl[3].pnl, 0);
  });
});

describe('trading stats and pages', () => {
  it('counts wins, losses, best and worst over sells with P&L', () => {
    const s = tradingStats([
      { cost: 100, fee: 1, pnl: null },
      { cost: 50, fee: 1, pnl: 10 },
      { cost: 50, fee: 1, pnl: -4 },
      { cost: 50, fee: 1, pnl: 0 },
    ]);
    assert.equal(s.totalTrades, 4);
    assert.equal(s.totalVolume, 250);
    assert.equal(s.profitableTrades, 1);
    assert.equal(s.losingTrades, 2, 'zero counts as a loss');
    assert.equal(s.bestTrade, 10);
    assert.equal(s.worstTrade, -4);
    assert.equal(s.averageProfit, 2);
    assert.equal(tradingStats([]).winRate, 0);
  });

  it('sums buys with fees and sells net of fees', () => {
    const flows = cashFlows([trade({ cost: 100, fee: 1 }), trade({ side: 'sell', cost: 150, fee: 2, amount: 0.5 })], new Map());
    assert.deepEqual(flows, { buyCost: 101, sellRevenue: 148, fees: 3, amountBought: 1 });
  });

  it('filters, clamps the page and lists exchanges from all trades', () => {
    const views = [
      { ...trade({ side: 'buy' }), exchange: 'binance', pnl: null, pnlPercent: null, costBasis: null, isDelisted: false },
      { ...trade({ side: 'sell' }), exchange: 'kraken', pnl: 1, pnlPercent: 1, costBasis: 1, isDelisted: false },
      { ...trade({ side: 'sell' }), exchange: 'binance', pnl: 1, pnlPercent: 1, costBasis: 1, isDelisted: false },
    ];
    const page = tradePage(views, tradingStats([]), { side: 'sell', exchange: null, marketType: null, page: 9, limit: 1 });
    assert.deepEqual([page.total, page.page, page.totalPages, page.trades[0].exchange], [2, 2, 2, 'binance']);
    assert.deepEqual(page.exchanges, ['binance', 'kraken']);
    assert.equal('truncated' in page, false);
  });

  it('parses the list query leniently', () => {
    const q = parseTradeListQuery({ days: 'abc', page: '-4', limit: '0', symbol: ' btc ', side: 'x', marketType: 'future', year: '2024' });
    assert.deepEqual(q, { days: 0, year: 2024, asset: 'BTC', side: null, exchange: null, marketType: 'future', page: 1, limit: 1 });
    assert.equal(parseTradeListQuery({ days: '30' }).days, 30);
    assert.equal(parseTradeListQuery({ search: 'all', limit: '999999' }).asset, null);
    assert.equal(parseTradeListQuery({ limit: '999999' }).limit, 100000);
  });
});

describe('holdings', () => {
  const balances = [
    { asset: 'BTC', total: 0.5, usdValue: 50, exchange: 'binance' },
    { asset: 'BTC', total: 0.25, usdValue: 25, exchange: 'kraken' },
    { asset: 'ETH', total: 1, usdValue: 25, exchange: 'binance' },
    { asset: 'SOL', total: 0.00001, usdValue: 0, exchange: 'binance' },
  ];

  it('sums assets across exchanges, largest first', () => {
    const [btc, eth] = aggregateHoldings(withoutDust(balances));
    assert.deepEqual([btc.asset, btc.totalAmount, btc.totalValue, btc.price, btc.percentOfPortfolio], ['BTC', 0.75, 75, 100, 75]);
    assert.deepEqual(btc.exchanges, ['binance', 'kraken']);
    assert.equal(eth.percentOfPortfolio, 25);
    assert.equal(withoutDust(balances).length, 3);
  });

  it('shares by exchange and change since a snapshot', () => {
    assert.deepEqual(exchangeShares(withoutDust(balances)), [
      { name: 'binance', value: 75, percentage: 75 },
      { name: 'kraken', value: 25, percentage: 25 },
    ]);
    assert.deepEqual(changeSince(110, 100), { change: 10, percent: 10 });
    assert.deepEqual(changeSince(110, null), { change: 0, percent: 0 });
    assert.deepEqual(changeSince(10, 0), { change: 10, percent: 0 });
  });

  it('computes an asset position with P&L on the amount bought', () => {
    const p = assetPosition('BTC', balances.slice(0, 2), { totalBuyCost: 60, totalSellRevenue: 10, totalAmountBought: 1.2, tradeCount: 3 });
    assert.deepEqual([p.totalAmount, p.totalValue, p.pnl, p.avgCost], [0.75, 75, 25, 50]);
    assert.equal(Math.round(p.pnlPercent * 1000) / 1000, 41.667);
    assert.equal(assetPosition('X', [], { totalBuyCost: 0, totalSellRevenue: 0, totalAmountBought: 0, tradeCount: 0 }).pnlPercent, 0);
  });

  it('paginates with a clamped page', () => {
    assert.deepEqual(paginate([1, 2, 3, 4, 5], 9, 2), { items: [5], pagination: { page: 3, perPage: 2, total: 5, totalPages: 3 } });
    assert.deepEqual(paginate([], 1, 20).pagination, { page: 1, perPage: 20, total: 0, totalPages: 1 });
  });
});

describe('portfolio history', () => {
  it('starts each range at the right time', () => {
    assert.equal(rangeStart('all').getTime(), 0);
    assert.equal(rangeStart('24h', 1e10).getTime(), 1e10 - 86_400_000);
  });

  it('downsamples with LTTB, keeping the ends and the peaks', () => {
    const data = Array.from({ length: 1000 }, (_, i) => ({ timestamp: String(i), value: i === 500 ? 1000 : Math.sin(i / 50) }));
    const out = downsample(data, 200);
    assert.equal(out.length, 200);
    assert.equal(out[0], data[0]);
    assert.equal(out[199], data[999]);
    assert.ok(out.some((p) => p.value === 1000), 'keeps the spike');
    assert.equal(downsample(data.slice(0, 10), 200).length, 10);
  });

  it('keeps the last snapshot of each day', () => {
    const p = (timestamp: string, value: number) => ({ timestamp, value });
    assert.deepEqual(lastPerDay([p('2026-01-01T08:00:00.000Z', 1), p('2026-01-01T20:00:00.000Z', 2), p('2026-01-03T01:00:00.000Z', 3)]), [p('2026-01-01T20:00:00.000Z', 2), p('2026-01-03T01:00:00.000Z', 3)]);
  });
});

describe('daily trade flows', () => {
  it('groups USD-quoted spot trades by UTC day, largest asset first', () => {
    const day = (d: number, h = 0) => new Date(Date.UTC(2026, 0, d, h));
    const flows = dailyFlows([
      trade({ symbol: 'ETH/USDT', cost: 50, timestamp: day(2, 9) }),
      trade({ symbol: 'BTC/USDT', cost: 200, timestamp: day(2, 23) }),
      trade({ symbol: 'BTC/EUR', side: 'sell', cost: 80, timestamp: day(5) }),
      trade({ symbol: 'SOL/BTC', cost: 1, timestamp: day(5) }),
      trade({ symbol: 'BTC/USDT:USDT', marketType: 'future', cost: 999, timestamp: day(5) }),
    ]);
    assert.deepEqual(flows, [
      { day: day(2).toISOString(), bought: 250, sold: 0, trades: 2, assets: ['BTC', 'ETH'] },
      { day: day(5).toISOString(), bought: 0, sold: 80, trades: 1, assets: ['BTC'] },
    ]);
  });
});
