import type { MapChart, MapFrame, MetricOutput, Pane, ValueFormat } from '../chart-spec';
import { censusRegionOf } from '../map-regions';
import { asOf, last, map, sma, TS } from '../math/time-series';
import { changeOverYear, countStates, latestCrossSection, mapPanel, pctOverYear, sahmRule, StateData, stateOfAsset, statePanel, stateSeries } from '../us-state-panel';
import type { UsState } from '../../../market-data/domain/us-states';
import { line, monthLabel, yearOf } from './helpers';
import { recessionRegions } from './macro-helpers';
import type { MetricContext, MetricDef } from './types';

const EMP = 'Emprego';
const MBF = 'Moeda, banca e finanças';
const UNEMP = 'Desemprego';
const CLAIMS = 'Ofertas e rotação';
const SOURCE = 'Dados por estado do BLS e do Departamento do Trabalho (via FRED), 50 estados e DC.';
/** Weekly claims per 100 000 residents above which a state is counted. */
const CLAIM_RATE_THRESHOLDS = [100, 200];
/** A date needs this many states with data to be offered on a map. */
const MIN_FRAME_STATES = 40;

type Compute = (ctx: MetricContext) => Promise<MetricOutput>;

function def(slug: string, title: string, category: string, subcategory: string, description: string, compute: Compute, perState = false): MetricDef {
  return { slug, title, category, subcategory, description: `${description} ${SOURCE}`, assets: perState ? 'us-state' : 'none', compute };
}

const stateOf = (ctx: MetricContext): UsState => {
  const st = stateOfAsset(ctx.asset);
  if (!st) throw new Error(`Estado desconhecido: ${ctx.asset}`);
  return st;
};

const pane = (series: Pane['series'], format: ValueFormat, extra: Partial<Pane> = {}): Pane => ({ height: 1, yScale: 'linear', format, series, ...extra });

/** Weekly claims smoothed over 4 weeks. */
const ma4 = (s: TS) => sma(s, 4);

/** Weekly claims per 100 000 residents (population is annual, in thousands). */
function perCapita(claims: TS, pop: TS): TS {
  return map(claims, (v, _i, t) => (v / asOf(pop, t)) * 100);
}

async function claimRates(ctx: MetricContext, kind: 'ICLAIMS' | 'CCLAIMS'): Promise<StateData[]> {
  const [claims, pop] = await Promise.all([statePanel(ctx, kind), statePanel(ctx, 'POP')]);
  return claims.map((d, i) => ({ state: d.state, s: perCapita(ma4(d.s), pop[i].s) }));
}

const finiteOrNull = (v: number) => (Number.isFinite(v) ? v : null);

/** The value at the end of every year, then the latest one, so the reader can go back in time. */
function stateFrames(panel: StateData[], latest: number): MapFrame[] {
  const first = Math.min(...panel.map((d) => d.s.t[0] ?? Infinity));
  if (!Number.isFinite(first)) return [];
  const days = [];
  for (let y = yearOf(first); y < yearOf(latest); y++) days.push(Date.UTC(y, 11, 31) / 864e5);
  days.push(latest);
  return days
    .map((day) => ({ date: day, label: monthLabel(day), values: panel.map((d) => (d.s.t[0] <= day ? finiteOrNull(asOf(d.s, day)) : null)) }))
    .filter((f) => f.values.filter((v) => v !== null).length >= MIN_FRAME_STATES);
}

function stateMap(panel: StateData[], format: ValueFormat, opts: Partial<MapChart> = {}): MapChart {
  const { day, rows } = latestCrossSection(panel);
  const areas = rows.map((r) => ({ id: r.state.fips, label: r.state.name, value: finiteOrNull(r.v), group: censusRegionOf(r.state.code) }));
  return { kind: 'map', map: 'us-states', areas, format, date: day, frames: stateFrames(panel, day), ...opts };
}

const countAbove = (panel: StateData[], threshold: number) => countStates(panel, (v) => v >= threshold, 45);

async function countOutput(ctx: MetricContext, lines: { label: string; s: TS }[], context?: Pane): Promise<MetricOutput> {
  const colors = ['s1', 's8', 's2'] as const;
  const series = lines.map((l, i) => line(l.label, l.s, { color: colors[i] }));
  const panes = [pane(series, 'num', { height: 3, yDomain: [0, 51] }), ...(context ? [context] : [])];
  const stats = lines.map((l) => ({ label: l.label, value: last(l.s)?.v ?? null, format: 'num' as const }));
  return { chart: { kind: 'time', xType: 'date', panes, regions: await recessionRegions(ctx) }, stats };
}

// ── Per state (pick the state) ──

async function unemploymentOfState(ctx: MetricContext): Promise<MetricOutput> {
  const st = stateOf(ctx);
  const [ur, us] = await Promise.all([stateSeries(ctx, st, 'UR'), ctx.series('fred.UNRATE')]);
  const change = changeOverYear(ur);
  const panes = [
    pane([line('EUA', us, { color: 'muted' }), line(st.name, ur, { color: 's1', width: 2 })], 'pct', { height: 3 }),
    pane([line('Variação em 12 meses (p.p.)', change, { style: 'bars' })], 'num', { height: 2, title: 'Variação em 12 meses (pontos percentuais)', hlines: [{ y: 0 }] }),
  ];
  const stats = [
    { label: `Desemprego em ${st.name}`, value: last(ur)?.v ?? null, format: 'pct' as const },
    { label: 'Variação em 12 meses (p.p.)', value: last(change)?.v ?? null, format: 'num' as const },
  ];
  return { chart: { kind: 'time', xType: 'date', panes, regions: await recessionRegions(ctx) }, stats };
}

async function sahmOfState(ctx: MetricContext): Promise<MetricOutput> {
  const st = stateOf(ctx);
  const [ur, us] = await Promise.all([stateSeries(ctx, st, 'UR'), ctx.series('fred.UNRATE')]);
  const sahm = sahmRule(ur);
  const series = [line('EUA', sahmRule(us), { color: 'muted' }), line(st.name, sahm, { color: 's1', width: 2 })];
  const panes = [pane(series, 'num', { hlines: [{ y: 0.5, label: 'Limiar 0,5' }] })];
  return { chart: { kind: 'time', xType: 'date', panes, regions: await recessionRegions(ctx) }, stats: [{ label: `Regra de Sahm em ${st.name}`, value: last(sahm)?.v ?? null, format: 'num' }] };
}

function claimsOfState(kind: 'ICLAIMS' | 'CCLAIMS', label: string): Compute {
  return async (ctx) => {
    const st = stateOf(ctx);
    const [claims, pop] = await Promise.all([stateSeries(ctx, st, kind), stateSeries(ctx, st, 'POP')]);
    const avg = ma4(claims);
    const yoy = pctOverYear(avg);
    const panes = [
      pane([line(label, claims, { color: 'muted' }), line('Média de 4 semanas', avg, { color: 's1', width: 2 })], 'compact', { height: 3, yScale: 'log' }),
      pane([line('Variação anual (média 4 sem.)', yoy, { style: 'bars' })], 'pct', { height: 2, title: 'Variação anual da média de 4 semanas', hlines: [{ y: 0 }] }),
    ];
    const stats = [
      { label: 'Média de 4 semanas', value: last(avg)?.v ?? null, format: 'compact' as const },
      { label: 'Por 100 mil habitantes', value: last(perCapita(avg, pop))?.v ?? null, format: 'num' as const },
      { label: 'Variação anual', value: last(yoy)?.v ?? null, format: 'pct' as const },
    ];
    return { chart: { kind: 'time', xType: 'date', panes, regions: await recessionRegions(ctx) }, stats };
  };
}

// ── Counts of states ──

async function statesUnemploymentRising(ctx: MetricContext): Promise<MetricOutput> {
  const change = mapPanel(await statePanel(ctx, 'UR'), changeOverYear);
  const context = pane([line('Desemprego nos EUA', await ctx.series('fred.UNRATE'), { color: 'ink' })], 'pct', { height: 2, title: 'Taxa de desemprego dos EUA' });
  return countOutput(ctx, [
    { label: 'Desemprego acima de há 12 meses', s: countStates(change, (v) => v > 0) },
    { label: 'Subida de 0,5 p.p. ou mais', s: countStates(change, (v) => v >= 0.5) },
  ], context);
}

async function statesSahmTriggered(ctx: MetricContext): Promise<MetricOutput> {
  const sahm = mapPanel(await statePanel(ctx, 'UR'), sahmRule);
  const context = pane([line('Regra de Sahm (EUA)', sahmRule(await ctx.series('fred.UNRATE')), { color: 'ink' })], 'num', { height: 2, title: 'Regra de Sahm, EUA', hlines: [{ y: 0.5 }] });
  return countOutput(ctx, [{ label: 'Estados com a regra de Sahm ativada', s: countStates(sahm, (v) => v >= 0.5) }], context);
}

async function statesClaimsOverPopulation(ctx: MetricContext): Promise<MetricOutput> {
  const rates = await claimRates(ctx, 'ICLAIMS');
  return countOutput(ctx, CLAIM_RATE_THRESHOLDS.map((n) => ({ label: `≥ ${n} por 100 mil hab. (${(n / 1000).toLocaleString('pt-PT')}%)`, s: countAbove(rates, n) })));
}

function statesClaimsRising(kind: 'ICLAIMS' | 'CCLAIMS'): Compute {
  return async (ctx) => {
    const yoy = mapPanel(await statePanel(ctx, kind), (s) => pctOverYear(ma4(s)));
    return countOutput(ctx, [
      { label: 'Acima de há um ano', s: countStates(yoy, (v) => v > 0, 45) },
      { label: 'Subida de 25% ou mais', s: countStates(yoy, (v) => v >= 25, 45) },
    ]);
  };
}

// ── Maps (latest week or month) ──

const risingStat = (m: MapChart, label: string, test: (v: number) => boolean) => ({ label, value: m.areas.filter((a) => a.value !== null && test(a.value)).length, format: 'num' as const });

async function unemploymentChangeMap(ctx: MetricContext): Promise<MetricOutput> {
  const chart = stateMap(mapPanel(await statePanel(ctx, 'UR'), changeOverYear), 'num', { mid: 0 });
  return { chart, stats: [risingStat(chart, 'Estados com desemprego a subir', (v) => v > 0)] };
}

async function sahmMap(ctx: MetricContext): Promise<MetricOutput> {
  const chart = stateMap(mapPanel(await statePanel(ctx, 'UR'), sahmRule), 'num', { mid: 0.5 });
  return { chart, stats: [risingStat(chart, 'Estados com a regra ativada (≥ 0,5)', (v) => v >= 0.5)] };
}

function claimsRateMap(kind: 'ICLAIMS' | 'CCLAIMS'): Compute {
  return async (ctx) => ({ chart: stateMap(await claimRates(ctx, kind), 'num') });
}

function claimsYoyMap(kind: 'ICLAIMS' | 'CCLAIMS'): Compute {
  return async (ctx) => {
    const chart = stateMap(mapPanel(await statePanel(ctx, kind), (s) => pctOverYear(ma4(s))), 'pct', { mid: 0 });
    return { chart, stats: [risingStat(chart, 'Estados acima de há um ano', (v) => v > 0)] };
  };
}

const IC = 'pedidos iniciais de subsídio de desemprego';
const CC = 'pedidos continuados de subsídio de desemprego (pessoas a receber)';

export const stateMetrics: MetricDef[] = [
  def('unemployment-rate-per-state', 'Taxa de desemprego por estado', EMP, UNEMP, 'Taxa de desemprego do estado escolhido, com a dos EUA em cinzento. Em baixo, a variação face a 12 meses antes.', unemploymentOfState, true),
  def('number-of-states-where-unemployment-rate-rises', 'Estados com o desemprego a subir', EMP, UNEMP, 'Quantos estados têm hoje uma taxa de desemprego mais alta do que há 12 meses, e quantos com uma subida de pelo menos 0,5 pontos. Quando a subida se espalha por quase todos os estados, a economia costuma estar a entrar em recessão.', statesUnemploymentRising),
  def('unemployment-rate-map', 'Mapa: variação do desemprego por estado', EMP, UNEMP, 'Variação da taxa de desemprego de cada estado nos últimos 12 meses, em pontos percentuais. Vermelho: subiu; azul: desceu.', unemploymentChangeMap),
  def('sahm-rule-per-state', 'Regra de Sahm por estado', MBF, 'Recessões', 'A regra de Sahm aplicada ao desemprego do estado escolhido: média de 3 meses menos o mínimo dessa média nos 12 meses anteriores. Acima de 0,5 pontos, o estado está provavelmente em recessão. A cinzento, a mesma conta para os EUA.', sahmOfState, true),
  def('number-of-states-sahm-rule-triggered', 'Estados com a regra de Sahm ativada', MBF, 'Recessões', 'Quantos estados têm a regra de Sahm em 0,5 pontos ou mais em cada mês.', statesSahmTriggered),
  def('map-of-states-sahm-rule-triggered', 'Mapa: regra de Sahm por estado', MBF, 'Recessões', 'O valor da regra de Sahm em cada estado no último mês. A vermelho, os estados acima do limiar de 0,5 pontos.', sahmMap),
  def('initial-claims-per-state', 'Pedidos iniciais de subsídio por estado', EMP, CLAIMS, `Novos ${IC} por semana no estado escolhido (sem ajuste sazonal) e a média de 4 semanas. Em baixo, a variação anual dessa média.`, claimsOfState('ICLAIMS', 'Pedidos iniciais'), true),
  def('number-of-states-initial-claims-over-population', 'Estados com muitos pedidos iniciais face à população', EMP, CLAIMS, `Quantos estados têm, na média de 4 semanas, ${IC} acima de 100 e de 200 por 100 mil habitantes por semana (0,1% e 0,2% da população).`, statesClaimsOverPopulation),
  def('initial-claims-map', 'Mapa: pedidos iniciais por 100 mil habitantes', EMP, CLAIMS, `Média de 4 semanas dos ${IC} por 100 mil habitantes, na última semana disponível.`, claimsRateMap('ICLAIMS')),
  def('number-of-states-initial-claims-yoy-rises', 'Estados com pedidos iniciais a subir', EMP, CLAIMS, `Quantos estados têm a média de 4 semanas dos ${IC} acima da do ano anterior, e quantos com uma subida de 25% ou mais.`, statesClaimsRising('ICLAIMS')),
  def('map-of-states-initial-claims-yoy-rises', 'Mapa: variação anual dos pedidos iniciais', EMP, CLAIMS, `Variação anual da média de 4 semanas dos ${IC} em cada estado.`, claimsYoyMap('ICLAIMS')),
  def('continued-claims-per-state', 'Pedidos continuados por estado', EMP, CLAIMS, `${CC[0].toUpperCase()}${CC.slice(1)} no estado escolhido (sem ajuste sazonal) e a média de 4 semanas. Em baixo, a variação anual dessa média.`, claimsOfState('CCLAIMS', 'Pedidos continuados'), true),
  def('continued-claims-map', 'Mapa: pedidos continuados por 100 mil habitantes', EMP, CLAIMS, `Média de 4 semanas dos ${CC} por 100 mil habitantes, na última semana disponível.`, claimsRateMap('CCLAIMS')),
  def('number-of-states-continued-claims-yoy-rises', 'Estados com pedidos continuados a subir', EMP, CLAIMS, `Quantos estados têm a média de 4 semanas dos ${CC} acima da do ano anterior, e quantos com uma subida de 25% ou mais.`, statesClaimsRising('CCLAIMS')),
  def('map-of-states-continued-claims-yoy-rises', 'Mapa: variação anual dos pedidos continuados', EMP, CLAIMS, `Variação anual da média de 4 semanas dos ${CC} em cada estado.`, claimsYoyMap('CCLAIMS')),
];
