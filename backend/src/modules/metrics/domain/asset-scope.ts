import { CM_PRICE_ASSETS } from '../../market-data/domain/assets';
import { COMPANIES } from '../../market-data/domain/companies';
import { STATE_ASSET_IDS, stateOfAsset } from './us-state-panel';
import { STABLECOINS, TRADFI_ASSETS, TRADFI_LABEL } from './definitions/helpers';
import type { AssetScope } from './definitions/types';
import { fillDaily } from './math/calendar';
import type { TS } from './math/time-series';

const CRYPTO_ASSETS = CM_PRICE_ASSETS.filter((a) => !STABLECOINS.has(a));
const TRADFI_IDS = TRADFI_ASSETS.map((a) => a.id);

export type AssetGroup = 'crypto' | 'tradfi' | 'us-state';

/** The assets a metric can be computed for; the first is the default. */
export function assetsFor(scope: AssetScope): string[] {
  switch (scope) {
    case 'btc':
      return ['btc'];
    case 'btc-eth':
      return ['btc', 'eth'];
    case 'crypto':
      return CRYPTO_ASSETS;
    case 'altcoin':
      return CRYPTO_ASSETS.filter((a) => a !== 'btc');
    case 'tradfi':
      return TRADFI_IDS;
    case 'crypto-tradfi':
      return [...CRYPTO_ASSETS, ...TRADFI_IDS];
    case 'stock':
      return COMPANIES.map((c) => c.alias);
    case 'us-state':
      return STATE_ASSET_IDS;
    case 'none':
      return [];
  }
}

export function assetLabel(id: string): string {
  return TRADFI_LABEL.get(id) ?? stateOfAsset(id)?.name ?? id.toUpperCase();
}

export function assetGroup(id: string): AssetGroup {
  if (TRADFI_LABEL.has(id)) return 'tradfi';
  return stateOfAsset(id) ? 'us-state' : 'crypto';
}

/**
 * Daily USD price of any asset. Crypto trades every day (Coin Metrics);
 * stocks, indices and commodities (Yahoo closes) are carried over weekends and
 * holidays, so day-based windows (200-day MA, 365-day ROI) mean the same for both.
 */
export async function assetPrice(read: (id: string) => Promise<TS>, asset: string): Promise<TS> {
  if (assetGroup(asset) === 'crypto') return read(`cm.${asset}.PriceUSD`);
  return fillDaily(await read(`yahoo.${asset}.close`));
}
