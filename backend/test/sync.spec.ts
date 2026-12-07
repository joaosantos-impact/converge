import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { connectionErrorMessage } from '../src/modules/exchanges/domain/connection-error';
import { maskStoredKey, previewKey } from '../src/modules/exchanges/domain/key-preview';
import { usdValue } from '../src/modules/exchanges/domain/usd-value';
import { baseAssets, symbolsFor } from '../src/modules/exchanges/infrastructure/ccxt/ccxt-markets';
import type { ExchangeConnector } from '../src/modules/exchanges/application/exchange-connector';
import type { ExchangeSession, FetchedTrade } from '../src/modules/exchanges/application/ports/exchange-gateway';
import type { StoredExchangeAccount } from '../src/modules/exchanges/domain/exchange-account';
import { AccountSyncService } from '../src/modules/sync/application/account-sync.service';
import { AccountRemovedError, AccountSyncRepository, ValuedBalance } from '../src/modules/sync/application/ports/account-sync.repository';
import { UserSyncService } from '../src/modules/sync/application/user-sync.service';
import type { SnapshotRepository } from '../src/modules/sync/application/ports/snapshot.repository';
import type { SyncLogRepository } from '../src/modules/sync/application/ports/sync-log.repository';
import { redundantSnapshots } from '../src/modules/sync/domain/snapshot-thinning';
import { cooldownLeft, cooldownMessage, isStale, SYNC_COOLDOWN_MS } from '../src/modules/sync/domain/sync-policy';
import { FULL_SCAN_EVERY_MS, historyStart, scanPlan } from '../src/modules/sync/domain/trade-history-start';
import { MemoryScanLog } from '../src/modules/sync/infrastructure/scan-log/redis-scan-log';

describe('exchange domain', () => {
  it('maps connection errors to user messages', () => {
    assert.match(connectionErrorMessage(new Error('binance {"code":-2015,"msg":"Invalid API-key, IP, or permissions"}'), 'binance'), /API Key inválida/);
    assert.match(connectionErrorMessage(new Error('Signature for this request is not valid.'), 'kraken'), /API Secret inválida/);
    assert.match(connectionErrorMessage(new Error('request timeout'), 'okx'), /demorou demasiado/);
    assert.equal(connectionErrorMessage('weird', 'okx'), 'Falha ao conectar à exchange: weird');
    assert.ok(connectionErrorMessage(new Error('x'.repeat(200)), 'okx').endsWith('...'));
  });

  it('masks and previews keys', () => {
    assert.equal(maskStoredKey('abcdefghij'), '****ghij');
    assert.equal(previewKey('short'), '••••••••');
    assert.equal(previewKey('ABCD1234567890WXYZ'), `ABCD${'•'.repeat(10)}WXYZ`);
  });

  it('values balances via USD pairs, then BTC or ETH', () => {
    const tickers = new Map([['SOL/USDC', 150], ['XMR/BTC', 0.002], ['BTC/USDT', 50000], ['LDO/ETH', 0.001]]);
    assert.equal(usdValue(tickers, 'USDT', 5), 5);
    assert.equal(usdValue(tickers, 'SOL', 2), 300);
    assert.equal(usdValue(tickers, 'XMR', 1), 100);
    assert.equal(usdValue(tickers, 'LDO', 1), 0, 'no ETH/USDT price');
    assert.equal(usdValue(tickers, 'BTC', 0), 0);
  });

  it('picks base assets and symbols from the markets', () => {
    const markets = {
      'BTC/USDT': { base: 'BTC', quote: 'USDT' }, 'ETH/BUSD': { base: 'ETH', quote: 'BUSD' }, 'USDC/USDT': { base: 'USDC', quote: 'USDT' },
      'DOGE/TRY': { base: 'DOGE', quote: 'TRY' }, 'BTC/USDT:USDT': { base: 'BTC', quote: 'USDT', swap: true }, 'ETH/USD': { base: 'ETH', quote: 'USD', future: true },
    };
    assert.deepEqual(baseAssets(markets, 'spot', false), ['BTC']);
    assert.deepEqual(baseAssets(markets, 'spot', true), ['BTC', 'ETH']);
    assert.deepEqual(baseAssets(markets, 'future', false).sort(), ['BTC', 'ETH']);
    assert.deepEqual(symbolsFor(markets, ['BTC', 'USDC', 'ETH'], 'spot', true), ['BTC/USDT', 'ETH/USD', 'ETH/BUSD'], 'any listed symbol, as before');
    assert.deepEqual(symbolsFor(markets, ['BTC', 'ETH'], 'future', false), ['BTC/USDT:USDT', 'ETH/USD'], 'the perpetual when it exists');
  });
});

describe('sync policy', () => {
  it('enforces the cooldown and spots stale runs', () => {
    const now = 1e12;
    assert.equal(cooldownLeft(new Date(now - 60_000), now), SYNC_COOLDOWN_MS - 60_000);
    assert.equal(cooldownLeft(new Date(now - SYNC_COOLDOWN_MS - 1), now), 0);
    assert.equal(cooldownMessage(61_000), 'Aguarda 2 minutos antes de sincronizar novamente.');
    assert.equal(cooldownMessage(1_000), 'Aguarda 1 minuto antes de sincronizar novamente.');
    const log = { id: 'l', startedAt: new Date(now - 11 * 60_000), finishedAt: null, status: 'running', synced: 0, failed: 0 };
    assert.equal(isStale(log, now), true);
    assert.equal(isStale({ ...log, status: 'completed' }, now), false);
  });

  it('starts a first sync at the exchange launch, later ones after the last trade', () => {
    assert.deepEqual(historyStart('Binance', null), { since: Date.UTC(2017, 6, 14), firstSync: true, source: 'founding' });
    assert.equal(historyStart('newex', null, 1e12).source, 'fallback');
    assert.deepEqual(historyStart('kraken', new Date(1000)), { since: 1001, firstSync: false, source: 'last trade' });
  });

  it('thins snapshots to the last one per user and day', () => {
    const at = (iso: string) => new Date(iso);
    const ids = redundantSnapshots([
      { id: 'a', userId: 'u', timestamp: at('2026-01-01T01:00Z') },
      { id: 'b', userId: 'u', timestamp: at('2026-01-01T09:00Z') },
      { id: 'c', userId: 'v', timestamp: at('2026-01-01T09:00Z') },
      { id: 'd', userId: 'u', timestamp: at('2026-01-02T09:00Z') },
    ]);
    assert.deepEqual(ids, ['a']);
  });
});

const account = (id: string): StoredExchangeAccount => ({
  id, userId: 'u', name: id, exchange: 'binance', apiKey: 'k', apiSecret: 's', apiPassphrase: null,
  isActive: true, lastSyncAt: null, lastSyncTradeCount: 0, createdAt: new Date(0), updatedAt: new Date(0),
});

class FakeData {
  balances = new Map<string, ValuedBalance[]>();
  trades: FetchedTrade[] = [];
  synced = new Map<string, number | undefined>();
  removed = new Set<string>();
  accounts = [account('a1'), account('a2')];
  async exists(id: string) { return !this.removed.has(id); }
  async activeAccounts() { return this.accounts; }
  async usersWithActiveAccounts() { return ['u']; }
  async replaceBalances(id: string, b: ValuedBalance[]) { if (this.removed.has(id)) throw new AccountRemovedError(id); this.balances.set(id, b); }
  async lastTradeAt(): Promise<Date | null> { return null; }
  async tradedAssets() { return ['OLD']; }
  async addTrades(_id: string, t: FetchedTrade[]) { this.trades.push(...t); }
  async markDelisted() {}
  async markSynced(id: string, count?: number) { this.synced.set(id, count); }
  async totalValue() { return 150; }
}

function fakeConnector(opts: { failFutures?: boolean; assetsSeen?: string[][] } = {}): ExchangeConnector {
  const session = (type: string): ExchangeSession => ({
    loadMarkets: async () => { if (type !== 'spot' && opts.failFutures) throw new Error('no futures'); },
    balances: async () => [{ asset: 'BTC', free: 1, locked: 0, total: 1 }, { asset: 'USDT', free: 50, locked: 0, total: 50 }],
    lastPrices: async () => new Map([['BTC/USDT', 100]]),
    spotBaseAssets: () => ['ETH'],
    trades: async (assets, _since, marketType) => {
      opts.assetsSeen?.push(assets);
      return [{ id: `${type}-1`, symbol: 'BTC/USDT', side: 'buy', type: 'limit', price: 1, amount: 1, cost: 1, fee: 0, feeCurrency: 'USDT', timestamp: new Date(0), marketType }];
    },
  });
  return { open: (_a: unknown, type = 'spot') => session(type) } as unknown as ExchangeConnector;
}

describe('account sync', () => {
  it('values balances, fetches spot and futures trades for every relevant asset', async () => {
    const data = new FakeData();
    const assetsSeen: string[][] = [];
    await new AccountSyncService(data as unknown as AccountSyncRepository, fakeConnector({ assetsSeen }), new MemoryScanLog()).sync(account('a1'));
    assert.deepEqual(data.balances.get('a1')?.map((b) => [b.asset, b.usdValue]), [['BTC', 100], ['USDT', 50]]);
    assert.deepEqual(assetsSeen[0], ['BTC', 'USDT', 'OLD', 'ETH']);
    assert.deepEqual(data.trades.map((t) => t.marketType), ['spot', 'future']);
    assert.equal(data.synced.get('a1'), 2);
  });

  it('between weekly scans, only fetches coins held or already traded', async () => {
    const data = new FakeData();
    data.lastTradeAt = async () => new Date(1_000);
    const scans = new MemoryScanLog();
    await scans.recordFullScan('a1', Date.now() - 60_000);
    const assetsSeen: string[][] = [];
    await new AccountSyncService(data as unknown as AccountSyncRepository, fakeConnector({ assetsSeen }), scans).sync(account('a1'));
    assert.deepEqual(assetsSeen[0], ['BTC', 'USDT', 'OLD']);
  });

  it('records a full scan so the next syncs are light', async () => {
    const scans = new MemoryScanLog();
    await new AccountSyncService(new FakeData() as unknown as AccountSyncRepository, fakeConnector(), scans).sync(account('a1'));
    assert.ok((await scans.lastFullScan('a1')) !== null);
  });

  it('keeps spot trades when no futures market works', async () => {
    const data = new FakeData();
    await new AccountSyncService(data as unknown as AccountSyncRepository, fakeConnector({ failFutures: true }), new MemoryScanLog()).sync(account('a1'));
    assert.equal(data.synced.get('a1'), 1);
  });

  it('stops quietly when the account is removed mid-sync', async () => {
    const data = new FakeData();
    const service = new AccountSyncService(data as unknown as AccountSyncRepository, fakeConnector(), new MemoryScanLog());
    data.removed.add('a1');
    await service.sync(account('a1'));
    assert.equal(data.synced.has('a1'), false);
  });
});

describe('user sync', () => {
  function setup(lastStartedAt: Date | null) {
    const data = new FakeData();
    const events: string[] = [];
    const logs = {
      latest: async () => (lastStartedAt ? { id: 'l0', startedAt: lastStartedAt, finishedAt: null, status: 'completed', synced: 1, failed: 0 } : null),
      start: async () => 'l1',
      complete: async (_id: string, s: number, f: number) => void events.push(`complete ${s}/${f}`),
      fail: async () => void events.push('fail'),
      trim: async () => void events.push('trim'),
    } as unknown as SyncLogRepository;
    const snapshots = {
      valueAt: async () => 100,
      create: async (_u: string, total: number, pnl: number, pct: number) => void events.push(`snapshot ${total} ${pnl} ${pct}`),
    } as unknown as SnapshotRepository;
    const accountSync = new AccountSyncService(data as unknown as AccountSyncRepository, fakeConnector(), new MemoryScanLog());
    return { events, service: new UserSyncService(data as unknown as AccountSyncRepository, accountSync, logs, snapshots) };
  }

  it('refuses during the cooldown unless told to skip it', async () => {
    const { service, events } = setup(new Date());
    const outcome = await service.sync('u');
    assert.equal(outcome.kind, 'cooling-down');
    assert.deepEqual(events, []);
    assert.equal((await service.sync('u', { skipCooldown: true })).kind, 'done');
  });

  it('syncs every account, snapshots the total with the change, and closes the log', async () => {
    const { service, events } = setup(null);
    const outcome = await service.sync('u');
    assert.deepEqual(outcome, { kind: 'done', synced: 2, failed: 0, totalValue: 150 });
    assert.deepEqual(events.slice(0, 2), ['snapshot 150 50 50', 'complete 2/0']);
  });
});

describe('trade scan plan', () => {
  const now = Date.UTC(2026, 11, 7);
  const incremental = { since: now - 3_600_000, firstSync: false, source: 'last trade' as const };

  it('scans every listed coin on the first sync', () => {
    assert.deepEqual(scanPlan({ since: 0, firstSync: true, source: 'founding' }, null, now), { full: true, since: 0 });
  });

  it('only fetches held and traded coins within a week of the last full scan', () => {
    assert.deepEqual(scanPlan(incremental, now - FULL_SCAN_EVERY_MS + 1, now), { full: false, since: incremental.since });
  });

  it('the weekly scan starts where the previous one did, so trades of coins bought and sold in between are found', () => {
    const last = now - FULL_SCAN_EVERY_MS - 1;
    assert.deepEqual(scanPlan(incremental, last, now), { full: true, since: last });
  });

  it('with no record of a full scan, looks back 30 days', () => {
    assert.deepEqual(scanPlan(incremental, null, now), { full: true, since: now - 30 * 86_400_000 });
  });
});
