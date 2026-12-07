import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { dayToIso, dayToYear, isoToDay, msToDay, normalizePoints, secToDay } from '../src/modules/market-data/domain/days';
import { joinChunks, mergeChunk, splitByYear } from '../src/modules/market-data/domain/chunks';
import { incrementalStart } from '../src/modules/market-data/infrastructure/persistence/prisma-series.repository';
import { ingestEnabled, selectJobs } from '../src/modules/market-data/application/ingest.service';
import { INGEST_JOBS } from '../src/modules/market-data/infrastructure/sources/job-catalog';
import { CONNECTORS } from '../src/modules/market-data/infrastructure/sources/connector-registry';
import { parseCoinMetricsRows } from '../src/modules/market-data/infrastructure/sources/coinmetrics.connector';
import { parseFredObservations } from '../src/modules/market-data/infrastructure/sources/fred.connector';
import { parseYahooChart } from '../src/modules/market-data/infrastructure/sources/yahoo.connector';
import { parseBlockchainChart } from '../src/modules/market-data/infrastructure/sources/blockchain.connector';
import { parseFearGreed } from '../src/modules/market-data/infrastructure/sources/alternative.connector';
import { parseBGeometrics } from '../src/modules/market-data/infrastructure/sources/bgeometrics.connector';
import { parseStablecoinTotal } from '../src/modules/market-data/infrastructure/sources/defillama.connector';
import { parsePageviews } from '../src/modules/market-data/infrastructure/sources/wikimedia.connector';
import { parseLongShort, parseOpenInterest } from '../src/modules/market-data/infrastructure/sources/binance-futures.connector';
import { sumOptionsOpenInterest } from '../src/modules/market-data/infrastructure/sources/deribit.connector';
import { redact } from '../src/modules/market-data/infrastructure/sources/http-client';
import { SERIES_ID_RE } from '../src/modules/market-data/domain/series';

describe('days', () => {
  it('round-trips ISO dates', () => {
    assert.equal(isoToDay('1970-01-01'), 0);
    assert.equal(isoToDay('2024-02-29'), 19782);
    assert.equal(dayToIso(19782), '2024-02-29');
    assert.equal(isoToDay('2026-12-03T00:00:00.000000000Z'), isoToDay('2026-12-03'));
  });
  it('converts timestamps to UTC days', () => {
    assert.equal(msToDay(Date.UTC(2020, 0, 1, 23, 59)), isoToDay('2020-01-01'));
    assert.equal(secToDay(Date.UTC(2020, 0, 2) / 1000), isoToDay('2020-01-02'));
    assert.equal(dayToYear(isoToDay('2019-12-31')), 2019);
  });
  it('normalizes: sorts, dedupes (last wins), drops NaN', () => {
    assert.deepEqual(normalizePoints([[3, 1], [1, 2], [3, 5], [2, NaN], [4, Infinity]]), [[1, 2], [3, 5]]);
  });
});

describe('chunks', () => {
  const d = (iso: string) => isoToDay(iso);
  it('splits points by calendar year', () => {
    const m = splitByYear([[d('2023-12-31'), 1], [d('2024-01-01'), 2]]);
    assert.deepEqual([...m.keys()], [2023, 2024]);
  });
  it('merges new days and revisions, keeps the rest', () => {
    const merged = mergeChunk({ days: [10, 11, 12], values: [1, 2, 3] }, [[11, 20], [13, 4]]);
    assert.deepEqual(merged, { days: [10, 11, 12, 13], values: [1, 20, 3, 4] });
  });
  it('reports no change when nothing differs', () => {
    assert.equal(mergeChunk({ days: [10, 11], values: [1, 2] }, [[11, 2]]), null);
  });
  it('creates a chunk from nothing', () => {
    assert.deepEqual(mergeChunk(null, [[5, 1]]), { days: [5], values: [1] });
  });
  it('joins chunks in year order and clips to a range', () => {
    const out = joinChunks(
      [
        { year: 2024, days: [d('2024-01-01'), d('2024-06-01')], values: [3, 4] },
        { year: 2023, days: [d('2023-01-01'), d('2023-06-01')], values: [1, 2] },
      ],
      d('2023-02-01'),
      d('2024-02-01'),
    );
    assert.deepEqual(out, { t: [d('2023-06-01'), d('2024-01-01')], v: [2, 3] });
  });
});

describe('incremental start', () => {
  it('is undefined (full fetch) when the job has no series or a series has no data', () => {
    assert.equal(incrementalStart([]), undefined);
    assert.equal(incrementalStart([100, null]), undefined);
  });
  it('is the oldest live series, ignoring series that stopped updating', () => {
    assert.equal(incrementalStart([1000, 998, 990]), 990);
    assert.equal(incrementalStart([1000, 998, 500]), 998); // 500 is a dead series
  });
});

describe('registry', () => {
  it('has unique job keys and a connector for every source', () => {
    const keys = INGEST_JOBS.map((j) => j.key);
    assert.equal(new Set(keys).size, keys.length);
    for (const j of INGEST_JOBS) assert.ok(CONNECTORS[j.source], j.source);
  });
  it('never has two Coin Metrics jobs writing the same series', () => {
    const seen = new Map<string, string>();
    for (const j of INGEST_JOBS.filter((x) => x.source === 'coinmetrics')) {
      const { assets, metrics } = j.params as { assets: string[]; metrics: string[] };
      for (const a of assets) for (const m of metrics) {
        const id = `cm.${a}.${m}`;
        assert.ok(!seen.has(id), `${id} in ${seen.get(id)} and ${j.key}`);
        seen.set(id, j.key);
      }
    }
  });
  it('selects jobs by source and key prefix', () => {
    assert.ok(selectJobs(INGEST_JOBS, { sources: ['fred'] }).every((j) => j.source === 'fred'));
    assert.deepEqual(selectJobs(INGEST_JOBS, { jobs: ['cm.onchain'] }).map((j) => j.key), ['cm.onchain.btc', 'cm.onchain.eth']);
  });
  it('only enables the cron in production or when asked', () => {
    assert.equal(ingestEnabled({}), false);
    assert.equal(ingestEnabled({ NODE_ENV: 'production' }), true);
    assert.equal(ingestEnabled({ NODE_ENV: 'production', MARKET_DATA_CRON: 'false' }), false);
    assert.equal(ingestEnabled({ MARKET_DATA_CRON: 'true' }), true);
  });
});

describe('connector parsers', () => {
  it('Coin Metrics rows → one series per asset/metric, skipping nulls', () => {
    const m = parseCoinMetricsRows(
      [
        { asset: 'btc', time: '2026-12-03T00:00:00.000000000Z', PriceUSD: '52984.73', CapMVRVCur: '1.01' },
        { asset: 'btc', time: '2026-12-04T00:00:00.000000000Z', PriceUSD: '45168.26', CapMVRVCur: null },
      ],
      ['PriceUSD', 'CapMVRVCur'],
    );
    assert.deepEqual(m.get('cm.btc.PriceUSD'), [[isoToDay('2026-12-03'), 52984.73], [isoToDay('2026-12-04'), 45168.26]]);
    assert.deepEqual(m.get('cm.btc.CapMVRVCur'), [[isoToDay('2026-12-03'), 1.01]]);
  });
  it('FRED skips "." (missing) observations', () => {
    const pts = parseFredObservations({ observations: [{ date: '2024-01-01', value: '3.7' }, { date: '2024-02-01', value: '.' }] });
    assert.deepEqual(pts, [[isoToDay('2024-01-01'), 3.7]]);
  });
  it('Yahoo stamps bars on the local trading day', () => {
    // 1970-01-02 14:30 UTC = 09:30 New York (EST, -5h)
    const r = parseYahooChart({
      chart: {
        result: [{ meta: { gmtoffset: -18000 }, timestamp: [138600], indicators: { quote: [{ close: [93] }], adjclose: [{ adjclose: [93] }] } }],
      },
    });
    assert.deepEqual(r.close, [[1, 93]]);
  });
  it('Yahoo throws on an error payload', () => {
    assert.throws(() => parseYahooChart({ chart: { error: { description: 'No data found' } } }), /No data found/);
  });
  it('BGeometrics rows: day from "d", the named field, nulls skipped', () => {
    const rows = [
      { d: '2022-12-07', unixTs: 1670371200, sopr: 0.9944 },
      { d: '2022-12-08', unixTs: 1670457600, sopr: null },
      { d: '2022-12-09', unixTs: 1670544000, sopr: '1.01' },
    ];
    assert.deepEqual(parseBGeometrics(rows, 'sopr'), [[isoToDay('2022-12-07'), 0.9944], [isoToDay('2022-12-09'), 1.01]]);
  });
  it('blockchain.com, alternative.me, DefiLlama, Wikimedia', () => {
    assert.deepEqual(parseBlockchainChart({ values: [{ x: 1282953600, y: 861.9 }] }), [[isoToDay('2010-08-28'), 861.9]]);
    assert.deepEqual(parseFearGreed({ data: [{ value: '8', timestamp: String(Date.UTC(2026, 11, 5) / 1000) }] }), [[isoToDay('2026-12-05'), 8]]);
    assert.deepEqual(
      parseStablecoinTotal([{ date: '1511913600', totalCirculatingUSD: { peggedUSD: 110105 } }, { date: '1512000000' }]),
      [[isoToDay('2017-11-29'), 110105]],
    );
    assert.deepEqual(parsePageviews({ items: [{ timestamp: '2024010100', views: 6371 }] }), [[isoToDay('2024-01-01'), 6371]]);
  });
  it('Binance futures open interest and long/short', () => {
    const ts = Date.UTC(2026, 11, 4);
    assert.deepEqual(parseOpenInterest([{ sumOpenInterest: '116497.5', sumOpenInterestValue: '5296489711.9', timestamp: ts }]), {
      oi: [[msToDay(ts), 116497.5]],
      oiUsd: [[msToDay(ts), 5296489711.9]],
    });
    const ls = parseLongShort([{ longShortRatio: '3.329', longAccount: '0.769', timestamp: ts }]);
    assert.equal(ls.ratio[0][1], 3.329);
    assert.ok(Math.abs(ls.longPct[0][1] - 76.9) < 1e-9);
  });
  it('Deribit sums option open interest in coins and USD', () => {
    assert.deepEqual(sumOptionsOpenInterest([{ open_interest: 8, underlying_price: 100 }, { open_interest: 2, underlying_price: 50 }]), { coins: 10, usd: 900 });
  });
});

describe('safety', () => {
  it('redacts API keys from URLs', () => {
    assert.equal(redact('https://x/obs?series_id=A&api_key=SECRET&file_type=json'), 'https://x/obs?series_id=A&api_key=***&file_type=json');
  });
  it('series ids are URL-safe', () => {
    assert.ok(SERIES_ID_RE.test('cm.btc.PriceUSD'));
    assert.ok(!SERIES_ID_RE.test('../etc'));
    assert.ok(!SERIES_ID_RE.test('yahoo.^GSPC'));
  });
});
