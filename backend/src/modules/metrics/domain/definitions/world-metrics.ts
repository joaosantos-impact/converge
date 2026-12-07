import type { MapChart, MapFrame, MetricOutput, ValueFormat } from '../chart-spec';
import { asOf, last, map, TS, zip } from '../math/time-series';
import { continentOf } from '../map-regions';
import { COUNTRIES, Country, EURO_AREA } from '../world-areas';
import { line, yearOf } from './helpers';
import type { MetricContext, MetricDef } from './types';

const NIP = 'Rendimento e produto';
const IMF_SOURCE = 'Fonte: FMI, World Economic Outlook. O ano corrente é uma estimativa do FMI.';
/** A policy rate older than this is a discontinued series (e.g. countries that joined the euro). */
const STALE_RATE_DAYS = 120;
/** First year the reader can pick on the IMF maps (the WEO starts in 1980). */
const FIRST_MAP_YEAR = 1980;
/** A year needs this many countries with data to be offered. */
const MIN_FRAME_COUNTRIES = 30;

interface CountryValue {
  country: Country;
  s: TS;
}

async function imfPanel(ctx: MetricContext, indicator: string): Promise<CountryValue[]> {
  return Promise.all(COUNTRIES.map(async (country) => ({ country, s: await ctx.series(`imf.${indicator}.${country.iso3}`) })));
}

/** The latest year most countries report. */
function mapYear(panel: CountryValue[]): number | null {
  const years = panel.map((p) => last(p.s)?.t).filter((d): d is number => d !== undefined).map(yearOf);
  if (!years.length) return null;
  years.sort((a, b) => a - b);
  return years[Math.floor(years.length / 2)];
}

function worldMap(rows: { country: Country; v: number }[], format: ValueFormat, opts: Partial<MapChart>): MapChart {
  const areas = rows.filter((r) => r.country.numeric && Number.isFinite(r.v)).map((r) => ({ id: r.country.numeric, label: r.country.name, value: r.v, group: continentOf(r.country.iso2) }));
  return { kind: 'map', map: 'world', areas, format, ...opts };
}

const yearStart = (year: number) => Date.UTC(year, 0, 1) / 864e5;

/** The IMF value for exactly that year (no carrying an older year forward). */
function valueIn(s: TS, day: number): number | null {
  const i = s.t.indexOf(day);
  return i >= 0 && Number.isFinite(s.v[i]) ? s.v[i] : null;
}

/** One cross-section per year, so the reader can go back in time. */
function imfFrames(panel: CountryValue[], lastYear: number): MapFrame[] {
  const frames: MapFrame[] = [];
  for (let year = FIRST_MAP_YEAR; year <= lastYear; year++) {
    const values = panel.map((p) => valueIn(p.s, yearStart(year)));
    if (values.filter((v) => v !== null).length >= MIN_FRAME_COUNTRIES) frames.push({ date: yearStart(year), label: String(year), values });
  }
  return frames;
}

function imfMap(indicator: string, format: ValueFormat, opts: Partial<MapChart>, worldLabel: string) {
  return async (ctx: MetricContext): Promise<MetricOutput> => {
    const panel = (await imfPanel(ctx, indicator)).filter((p) => p.country.numeric && p.s.t.length);
    const year = mapYear(panel);
    if (year === null) return { chart: worldMap([], format, opts), notes: ['Sem dados do FMI.'] };
    const day = yearStart(year);
    const areas = panel.map((p) => ({ id: p.country.numeric, label: p.country.name, value: valueIn(p.s, day), group: continentOf(p.country.iso2) }));
    const chart: MapChart = { kind: 'map', map: 'world', areas, format, frames: imfFrames(panel, year), ...opts };
    const world = asOf(await ctx.series(`imf.${indicator}.WEOWORLD`), day);
    const stats = Number.isFinite(world) ? [{ label: `${worldLabel} (${year})`, value: world, format }] : [];
    return { chart, stats, notes: [`Valores de ${year}. Escolhe outro ano por cima do mapa.`] };
  };
}

async function policyRateMap(ctx: MetricContext): Promise<MetricOutput> {
  const read = (area: string) => ctx.series(`bis.policy.${area}`);
  const ecb = await read('XM');
  const newest = Math.max(ecb.t[ecb.t.length - 1] ?? 0, ...(await Promise.all(['US', 'GB', 'JP'].map(read))).map((s) => last(s)?.t ?? 0));
  const fresh = (s: TS) => (s.t.length && newest - s.t[s.t.length - 1] <= STALE_RATE_DAYS ? s.v[s.v.length - 1] : NaN);
  const rows = await Promise.all(COUNTRIES.map(async (country) => {
    const own = fresh(await read(country.iso2));
    return { country, v: Number.isFinite(own) ? own : EURO_AREA.has(country.iso2) ? fresh(ecb) : NaN };
  }));
  const chart = worldMap(rows, 'pct', { date: newest });
  return { chart, stats: [{ label: 'BCE (área do euro)', value: fresh(ecb), format: 'pct' }], notes: ['Os países do euro têm a taxa do BCE (taxa de depósito).'] };
}

function worldTotal(indicator: string, label: string, mul: number) {
  return async (ctx: MetricContext): Promise<MetricOutput> => {
    const s = map(await ctx.series(`imf.${indicator}.WEOWORLD`), (v) => v * mul);
    const growth = zip(s, { t: s.t.map((d) => d + 365), v: s.v }, (a, b) => (a / b - 1) * 100);
    const panes = [
      { height: 3, yScale: 'log' as const, format: 'usd' as const, series: [line(label, s, { style: 'bars', color: 's1' })] },
      { height: 2, yScale: 'linear' as const, format: 'pct' as const, title: 'Variação anual (dólares correntes)', series: [line('Variação anual', growth, { style: 'bars' })], hlines: [{ y: 0 }] },
    ];
    return { chart: { kind: 'time', xType: 'date', panes }, stats: [{ label: `${label} (${yearOf(last(s)?.t ?? 0)})`, value: last(s)?.v ?? null, format: 'usd' }] };
  };
}

function def(slug: string, title: string, category: string, subcategory: string, description: string, compute: MetricDef['compute']): MetricDef {
  return { slug, title, category, subcategory, description, assets: 'none', compute };
}

export const worldMetrics: MetricDef[] = [
  def('global-gdp-growth-rate-map', 'Mapa: crescimento do PIB no mundo', NIP, 'PIB e PNB', `Crescimento real do PIB de cada país no último ano. Azul: crescimento; vermelho: contração. ${IMF_SOURCE}`, imfMap('NGDP_RPCH', 'pct', { mid: 0, higherIsBetter: true }, 'Mundo')),
  def('world-gdp-current-usd', 'PIB mundial (dólares correntes)', NIP, 'PIB e PNB', `Soma do PIB de todos os países, em dólares correntes à taxa de câmbio de mercado. ${IMF_SOURCE}`, worldTotal('NGDPD', 'PIB mundial', 1e9)),
  def('world-gdp-per-capita-current-usd', 'PIB mundial per capita (dólares correntes)', NIP, 'PIB e PNB', `PIB mundial por habitante, em dólares correntes. ${IMF_SOURCE}`, worldTotal('NGDPDPC', 'PIB per capita', 1)),
  def('global-government-debt-to-gdp-map', 'Mapa: dívida pública em % do PIB', NIP, 'Dívida', `Dívida bruta das administrações públicas em percentagem do PIB. ${IMF_SOURCE}`, imfMap('GGXWDG_NGDP', 'pct', {}, 'Mundo')),
  def('global-inflation-rate-map', 'Mapa: inflação no mundo', 'Preços', 'Inflação', `Inflação média dos preços no consumidor em cada país. A escala centra-se nos 2%, o objetivo da maioria dos bancos centrais. ${IMF_SOURCE}`, imfMap('PCPIPCH', 'pct', { mid: 2 }, 'Mundo')),
  def('global-unemployment-rate-map', 'Mapa: desemprego no mundo', 'Emprego', 'Desemprego', `Taxa de desemprego de cada país (definições nacionais). ${IMF_SOURCE}`, imfMap('LUR', 'pct', {}, 'Mundo')),
  def('global-interest-rate-map', 'Mapa: taxas de juro dos bancos centrais', 'Moeda, banca e finanças', 'Taxas de juro', 'Taxa de juro de referência de cada banco central no último mês (Banco de Pagamentos Internacionais, BIS).', policyRateMap),
];
