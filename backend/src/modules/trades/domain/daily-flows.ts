import { baseAsset } from './trade';
import { isUsdSpot } from './usd-valuation';

type FlowTrade = { symbol: string; side: string; marketType: string; cost: number; timestamp: Date };

/** What was bought and sold on one day, in USD (spot trades quoted in USD/EUR/stablecoins). */
export interface DailyFlow {
  /** Midnight UTC of the day, ISO. */
  day: string;
  bought: number;
  sold: number;
  trades: number;
  /** Assets traded that day, the largest amount first. */
  assets: string[];
}

const DAY_MS = 24 * 60 * 60 * 1000;

/** Spot trades grouped by UTC day, oldest first. */
export function dailyFlows(trades: FlowTrade[]): DailyFlow[] {
  const days = new Map<number, { bought: number; sold: number; trades: number; byAsset: Map<string, number> }>();
  for (const t of trades) {
    if (!isUsdSpot(t) || !Number.isFinite(t.cost)) continue;
    const key = Math.floor(t.timestamp.getTime() / DAY_MS);
    const d = days.get(key) ?? { bought: 0, sold: 0, trades: 0, byAsset: new Map() };
    if (t.side === 'sell') d.sold += t.cost;
    else d.bought += t.cost;
    d.trades += 1;
    const asset = baseAsset(t.symbol) ?? t.symbol;
    d.byAsset.set(asset, (d.byAsset.get(asset) ?? 0) + t.cost);
    days.set(key, d);
  }
  return [...days]
    .sort((a, b) => a[0] - b[0])
    .map(([key, d]) => ({
      day: new Date(key * DAY_MS).toISOString(),
      bought: d.bought,
      sold: d.sold,
      trades: d.trades,
      assets: [...d.byAsset].sort((a, b) => b[1] - a[1]).map(([asset]) => asset),
    }));
}
