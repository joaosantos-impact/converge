import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { US_STATES } from '../src/modules/market-data/domain/us-states';
import { parseBisPolicyRates } from '../src/modules/market-data/infrastructure/sources/bis.connector';
import { splitCsvLine } from '../src/modules/market-data/infrastructure/sources/csv';
import { parseImfValues } from '../src/modules/market-data/infrastructure/sources/imf.connector';
import { parseZillowUs } from '../src/modules/market-data/infrastructure/sources/zillow.connector';
import { assetGroup, assetLabel, assetsFor } from '../src/modules/metrics/domain/asset-scope';
import { compactChart } from '../src/modules/metrics/domain/chart-compaction';
import type { MapChart } from '../src/modules/metrics/domain/chart-spec';
import { cyclePhases } from '../src/modules/metrics/domain/definitions/business-cycles';
import { averagePath } from '../src/modules/metrics/domain/definitions/event-paths';
import { dayOf } from '../src/modules/metrics/domain/math/calendar';
import { belowZeroEpisodes } from '../src/modules/metrics/domain/math/events';
import type { TS } from '../src/modules/metrics/domain/math/time-series';
import { broadControlChanges, chamberChanges, distributionRow, zScoreRow } from '../src/modules/metrics/domain/political-events';
import { broadControl, congressTerms, regimeAt } from '../src/modules/metrics/domain/politics';
import { changeOverYear, countStates, pctOverYear, sahmRule, stateOfAsset } from '../src/modules/metrics/domain/us-state-panel';
import { COUNTRIES, EURO_AREA } from '../src/modules/metrics/domain/world-areas';
import { censusRegionOf, continentOf } from '../src/modules/metrics/domain/map-regions';
import { weeklyRates } from '../src/modules/metrics/domain/fx';

const monthly = (values: number[], fromYear = 2000): TS => ({ t: values.map((_, i) => dayOf(fromYear, i)), v: values });
const daily = (values: number[], start = 10_000): TS => ({ t: values.map((_, i) => start + i), v: values });

describe('market-data parsers (IMF, BIS, Zillow)', () => {
  it('splits quoted CSV cells', () => {
    assert.deepEqual(splitCsvLine('M,CN,"a, b",12.5,"say ""hi"""'), ['M', 'CN', 'a, b', '12.5', 'say "hi"']);
  });

  it('keeps IMF countries and the world aggregate, up to the given year', () => {
    const body = { values: { NGDP_RPCH: { PRT: { '2024': 1.9, '2025': 2, '2030': 1.5 }, WEOWORLD: { '2025': 3.1 }, APQ: { '2025': 4 } } } };
    const out = parseImfValues(body, 'NGDP_RPCH', 2025);
    assert.ok(out.has('PRT') && out.has('WEOWORLD'));
    assert.equal(out.get('PRT')?.length, 2); // the 2030 projection is dropped
  });

  it('reads BIS policy rates by economy and month', () => {
    const csv = 'FREQ,REF_AREA,TITLE,TIME_PERIOD,OBS_VALUE\nM,US,"Policy rate, US",2024-01,5.33\nM,US,"Policy rate, US",2024-02,5.33\nM,XM,"ECB",2024-02,\n';
    const out = parseBisPolicyRates(csv);
    assert.equal(out.get('US')?.length, 2);
    assert.equal(out.has('XM'), false);
  });

  it('reads the Zillow United States row on month starts', () => {
    const csv = 'RegionID,SizeRank,RegionName,RegionType,StateName,2000-01-31,2000-02-29\n102001,0,United States,country,,100,101\n394913,1,"New York, NY",msa,NY,200,201';
    assert.deepEqual(parseZillowUs(csv).map(([, v]) => v), [100, 101]);
    assert.equal(parseZillowUs(csv)[1][0], dayOf(2000, 1));
  });
});

describe('state panels', () => {
  it('has 50 states and DC as selectable assets', () => {
    assert.equal(US_STATES.length, 51);
    assert.equal(assetsFor('us-state').length, 51);
    assert.equal(assetGroup('us-ca'), 'us-state');
    assert.equal(assetLabel('us-dc'), 'District of Columbia');
    assert.equal(stateOfAsset('btc'), undefined);
  });

  it('computes the Sahm rule on a monthly unemployment rate', () => {
    const ur = monthly([...Array(15).fill(4), 4.5, 5, 5.5]);
    const s = sahmRule(ur);
    assert.ok(Number.isNaN(s.v[11]));
    assert.equal(s.v[14], 0);
    assert.ok(Math.abs(s.v[17] - 1) < 1e-9); // 3-month average 5 minus the earlier low of 4
  });

  it('compares with the same week or month a year earlier', () => {
    const weekly: TS = { t: Array.from({ length: 60 }, (_, i) => 10_000 + 7 * i), v: Array.from({ length: 60 }, (_, i) => 100 + i) };
    assert.equal(changeOverYear(weekly).v[52], 52);
    assert.ok(Math.abs(pctOverYear(monthly(Array.from({ length: 13 }, (_, i) => 100 + i))).v[12] - 12) < 1e-9);
  });

  it('counts states meeting a condition, ignoring stale values', () => {
    const a = { state: US_STATES[0], s: monthly([1, 2, 3]) };
    const b = { state: US_STATES[1], s: monthly([3]) };
    assert.deepEqual(countStates([a, b], (v) => v >= 2).v, [1, 2, 1]); // b's January value is stale by March
  });
});

describe('world areas and maps', () => {
  it('maps countries to world-atlas ids and PT names', () => {
    const pt = COUNTRIES.find((c) => c.iso3 === 'PRT');
    assert.equal(pt?.numeric, '620');
    assert.equal(pt?.name, 'Portugal');
    assert.ok(EURO_AREA.has('PT') && EURO_AREA.has('BG') && !EURO_AREA.has('GB'));
  });

  it('rounds map values and reports their date', () => {
    const chart: MapChart = { kind: 'map', map: 'world', format: 'pct', date: 20_000, areas: [{ id: '620', label: 'Portugal', value: 1.23456789 }] };
    assert.equal(compactChart(chart), 20_000);
    assert.equal(chart.areas[0].value, 1.2346);
  });

  it('rounds the values of every selectable date', () => {
    const chart: MapChart = { kind: 'map', map: 'world', format: 'pct', areas: [], frames: [{ date: 1, label: '1970', values: [1.23456789, null] }] };
    compactChart(chart);
    assert.deepEqual(chart.frames?.[0].values, [1.235, null]);
  });

  it('puts countries and states in the regions the reader can zoom into', () => {
    assert.equal(continentOf('PT'), 'Europa');
    assert.equal(continentOf('BR'), 'América do Sul');
    assert.equal(continentOf('AQ'), undefined);
    assert.equal(censusRegionOf('TX'), 'Sul');
    assert.equal(censusRegionOf('CA'), 'Oeste');
    const mapped = COUNTRIES.filter((c) => c.numeric && continentOf(c.iso2)).length;
    assert.ok(mapped > 220, `only ${mapped} countries have a continent`);
  });
});

describe('euro rates', () => {
  it('keeps the last rate of each week and skips gaps', () => {
    const s: TS = { t: [7, 8, 9, 14, 15], v: [1.1, 1.123456, NaN, 1.2, NaN] };
    assert.deepEqual(weeklyRates(s), { t: [8, 14], v: [1.1235, 1.2] });
  });
});

describe('yield curve episodes and business cycles', () => {
  it('merges nearby inversions into one episode and ignores short blips', () => {
    const s = daily([...Array(100).fill(1), -1, ...Array(50).fill(1), ...Array(20).fill(-1), ...Array(30).fill(1), ...Array(40).fill(-1), ...Array(200).fill(1)]);
    const eps = belowZeroEpisodes(s, 5, 180, 90);
    assert.equal(eps.length, 1);
    assert.equal(eps[0].start, s.t[151]);
    assert.equal(eps[0].daysBelow, 60);
    assert.equal(eps[0].end, s.t[241]);
  });

  it('classifies the four phases of the leading indicator', () => {
    const phases = cyclePhases(monthly([99, 99.5, 100, 100.5, 101, 100.5, 100, 99.5, 99, 98.5, 99, 99.5, 100]));
    assert.deepEqual(phases.v, [0, 0, 0, 2, 3, 3, 3, 3, 1, 0]);
  });

  it('averages aligned paths', () => {
    const avg = averagePath([{ t: [0, 7, 14], v: [0, 10, 20] }, { t: [0, 7, 14, 21], v: [0, 0, 0, 0] }]);
    assert.deepEqual(avg.v, [0, 5, 10]);
  });
});

describe('political events', () => {
  it('derives Congress terms and broad control', () => {
    const terms = congressTerms();
    assert.equal(terms[0].start, dayOf(1871, 2, 4));
    assert.deepEqual([terms.at(-1)?.house, terms.at(-1)?.senate], ['R', 'R']);
    const r = regimeAt(dayOf(2010, 5, 1));
    assert.ok(r && broadControl(r) === 'D');
  });

  it('flags chamber and broad control changes', () => {
    const house = chamberChanges('house');
    assert.ok(house.some((e) => e.changed && e.to === 'R' && e.label === '1995'));
    assert.ok(broadControlChanges().every((e, i, all) => i === 0 || e.to !== all[i - 1].to));
  });

  it('summarises distributions and z-scores', () => {
    assert.deepEqual(distributionRow([10, -5, 20, NaN]), [3, 10, 25 / 3, (2 / 3) * 100, -5, 20]);
    const z = zScoreRow([10, 12, 14], [0, 2, 4]);
    assert.equal(z[3], 10);
    assert.ok((z[4] as number) > 5);
  });
});
