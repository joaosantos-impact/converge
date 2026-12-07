import type { BarChart, HeatmapChart, MetricOutput, TableChart, ValueFormat } from '../chart-spec';
import { toMonthly } from '../math/calendar';
import { mean, quantile, TS } from '../math/time-series';
import { chamberChanges, distributionRow, forwardReturn, monthlyTotalReturn, PoliticalEvent } from '../political-events';
import { Party, presidentAt, REGIME_LABEL, RegimeGroup, regimeAt, regimeGroups } from '../politics';
import { yoy } from './macro-helpers';
import { def, distributionTable, GROUPS, HORIZON_LABELS, HORIZONS, MONTHLY_NOTE } from './politics-helpers';
import type { MetricContext, MetricDef } from './types';

const MACRO_NOTE = 'Médias dos meses (ou trimestres) em que cada regime esteve em vigor; dados da FRED desde o pós-guerra.';

const inGroup = (day: number, g: RegimeGroup) => {
  const r = regimeAt(day);
  return r !== null && regimeGroups(r).includes(g);
};

/** Mean of a series over the observations that fall in each regime group. */
const groupMeans = (s: TS) => GROUPS.map((g) => mean(s.v.filter((v, i) => Number.isFinite(v) && inGroup(s.t[i], g))));

function macroTable(columns: { label: string; s: TS; format?: ValueFormat }[]): TableChart {
  const means = columns.map((c) => groupMeans(c.s));
  return {
    kind: 'table',
    columns: columns.map((c) => ({ label: c.label, format: c.format ?? 'pct' })),
    rows: GROUPS.map((g, i) => ({ label: REGIME_LABEL[g], values: means.map((m) => m[i]) })),
  };
}

/** 12-month change in points (monthly data). */
const change12 = (s: TS): TS => ({ t: s.t, v: s.v.map((x, i) => (i >= 12 ? x - s.v[i - 12] : NaN)) });

async function laborAndRates(ctx: MetricContext): Promise<MetricOutput> {
  const [ur, dff, gs10] = await Promise.all([ctx.series('fred.UNRATE'), ctx.series('fred.DFF'), ctx.series('shiller.gs10')]);
  const since = ur.t[0] ?? 0;
  const chart = macroTable([
    { label: 'Desemprego médio', s: ur },
    { label: 'Variação anual do desemprego (p.p.)', s: change12(ur), format: 'num' },
    { label: 'Fed funds médio', s: toMonthly(dff, 'mean') },
    { label: 'Taxa a 10 anos média', s: { t: gs10.t.filter((d) => d >= since), v: gs10.v.filter((_, i) => gs10.t[i] >= since) } },
  ]);
  return { chart, notes: [MACRO_NOTE, 'Desemprego desde 1948, fed funds desde 1954.'] };
}

async function growthAndInflation(ctx: MetricContext): Promise<MetricOutput> {
  const [gdp, cpi, payrolls] = await Promise.all([ctx.series('fred.A191RL1Q225SBEA'), ctx.series('fred.CPIAUCSL'), ctx.series('fred.PAYEMS')]);
  const chart = macroTable([
    { label: 'Crescimento real do PIB (anualizado)', s: gdp },
    { label: 'Inflação CPI (anual)', s: yoy(cpi) },
    { label: 'Crescimento do emprego (anual)', s: yoy(payrolls) },
  ]);
  return { chart, notes: [MACRO_NOTE, 'PIB trimestral desde 1947; CPI e emprego mensais desde 1948 e 1940.'] };
}

interface Condition {
  label: string;
  test: (day: number) => boolean;
}

async function macroConditions(ctx: MetricContext): Promise<Condition[]> {
  const byDay = (s: TS) => new Map(s.t.map((d, i) => [d, s.v[i]]));
  const inflation = byDay(yoy(await ctx.series('fred.CPIAUCSL')));
  const ur = byDay(change12(await ctx.series('fred.UNRATE')));
  const at = (m: Map<number, number>, day: number) => m.get(day) ?? NaN;
  return [
    { label: 'Inflação acima de 4%', test: (d) => at(inflation, d) > 4 },
    { label: 'Inflação até 4%', test: (d) => at(inflation, d) <= 4 },
    { label: 'Desemprego a subir (12 meses)', test: (d) => at(ur, d) > 0 },
    { label: 'Desemprego a descer (12 meses)', test: (d) => at(ur, d) <= 0 },
  ];
}

async function forwardByMacroAndRegime(ctx: MetricContext): Promise<MetricOutput> {
  const tr = await monthlyTotalReturn(ctx);
  const conditions = await macroConditions(ctx);
  const parties: (Party | null)[] = ['D', 'R', null];
  const cell = (c: Condition, p: Party | null) => {
    const r = tr.t.filter((d) => c.test(d) && (p === null || presidentAt(d)?.party === p)).map((d) => forwardReturn(tr, d, 12)).filter(Number.isFinite);
    return r.length >= 12 ? quantile(r, 0.5) : null;
  };
  const chart: HeatmapChart = { kind: 'heatmap', rows: conditions.map((c) => c.label), cols: ['Presidente democrata', 'Presidente republicano', 'Todos'], values: conditions.map((c) => parties.map((p) => cell(c, p))), format: 'pct' };
  return { chart, notes: ['Retorno mediano do S&P 500 (com dividendos) nos 12 meses seguintes, partindo de cada mês desde 1948 com essa condição. Células com menos de 12 meses ficam vazias.'] };
}

function eventsBy(changes: PoliticalEvent[], keep: (e: PoliticalEvent) => boolean) {
  return changes.filter(keep).map((e) => e.day);
}

async function congressDistributions(ctx: MetricContext): Promise<MetricOutput> {
  const tr = await monthlyTotalReturn(ctx);
  const house = chamberChanges('house');
  const senate = chamberChanges('senate');
  const row = (label: string, days: number[]) => ({ label, values: distributionRow(days.filter((d) => d > tr.t[0]).map((d) => forwardReturn(tr, d, 12))) });
  const unchanged = house.filter((e, i) => !e.changed && !senate[i].changed).map((e) => e.day);
  const rows = [
    row('Câmara passa para democratas', eventsBy(house, (e) => e.changed && e.to === 'D')),
    row('Câmara passa para republicanos', eventsBy(house, (e) => e.changed && e.to === 'R')),
    row('Senado passa para democratas', eventsBy(senate, (e) => e.changed && e.to === 'D')),
    row('Senado passa para republicanos', eventsBy(senate, (e) => e.changed && e.to === 'R')),
    row('Nenhuma câmara muda', unchanged),
  ];
  return { chart: distributionTable(rows, '12 meses') };
}

async function chamberChangeForward(ctx: MetricContext): Promise<MetricOutput> {
  const tr = await monthlyTotalReturn(ctx);
  const house = chamberChanges('house');
  const senate = chamberChanges('senate');
  const median = (days: number[]) => HORIZONS.map((h) => quantile(days.filter((d) => d > tr.t[0]).map((d) => forwardReturn(tr, d, h)).filter(Number.isFinite), 0.5));
  const series: BarChart['series'] = [
    { label: 'Câmara muda de maioria', values: median(eventsBy(house, (e) => e.changed)), color: 's2' },
    { label: 'Senado muda de maioria', values: median(eventsBy(senate, (e) => e.changed)), color: 's7' },
    { label: 'Nenhuma muda', values: median(house.filter((e, i) => !e.changed && !senate[i].changed).map((e) => e.day)), color: 'muted' },
  ];
  return { chart: { kind: 'bars', categories: HORIZON_LABELS, series, format: 'pct' } };
}

export const politicsCongressMacroMetrics: MetricDef[] = [
  def('congress-control-change-forward-return-distributions', 'Retornos depois de mudar a maioria no Congresso', 'Congresso', `Distribuição do retorno do S&P 500 nos 12 meses seguintes ao início de cada Congresso (desde 1873), conforme a câmara que mudou de maioria e para que partido. ${MONTHLY_NOTE}`, congressDistributions),
  def('congress-chamber-change-forward-returns', 'Retornos seguintes por mudança de câmara', 'Congresso', `Retorno mediano do S&P 500 a 3, 6, 12 e 24 meses do início de cada Congresso, quando a Câmara ou o Senado mudam de maioria e quando nada muda. ${MONTHLY_NOTE}`, chamberChangeForward),
  def('labor-and-rates-by-political-regime', 'Emprego e juros por regime político', 'Contexto macro', 'Desemprego, a sua variação, a taxa dos fed funds e a taxa a 10 anos, em média, em cada regime político.', laborAndRates),
  def('growth-and-inflation-by-political-regime', 'Crescimento e inflação por regime político', 'Contexto macro', 'Crescimento real do PIB, inflação e crescimento do emprego, em média, em cada regime político.', growthAndInflation),
  def('forward-returns-by-starting-macro-condition-and-regime', 'Retornos seguintes por contexto macro e partido', 'Contexto macro', 'O S&P 500 rende de forma diferente conforme a inflação e o desemprego de partida? E isso muda com o partido do presidente?', forwardByMacroAndRegime),
];
