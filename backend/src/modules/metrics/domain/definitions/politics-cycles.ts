import type { BarChart, MetricOutput } from '../chart-spec';
import { yearOfDay } from '../math/calendar';
import { mean, quantile } from '../math/time-series';
import { std } from '../math/statistics';
import { distributionRow, forwardReturn, inaugurations, monthlyTotalReturn, zScoreRow } from '../political-events';
import { annualTotalReturns } from '../political-returns';
import { Party, PRESIDENCIES, presidentAt, REGIME_LABEL, REGIME_TONE, RegimeGroup, regimeAt, regimeGroups, termStart, termYear } from '../politics';
import { shillerMonthly } from '../sp500';
import { eventPathsChart } from './event-paths';
import { monthLabel } from './helpers';
import { recessionPeriods } from './macro-helpers';
import { def, distributionTable, GROUPS, MONTHLY_NOTE, partyTone, RETURNS_NOTE, Z_NOTE, zScoreTable } from './politics-helpers';
import type { MetricContext, MetricDef } from './types';

const SUB = 'Ciclos presidenciais';
const TERM_LABELS = ['1.º ano', '2.º ano', '3.º ano', '4.º ano (eleições)'];

async function inaugurationStudy(ctx: MetricContext): Promise<MetricOutput> {
  const spx = await ctx.price('gspc');
  const starts = PRESIDENCIES.filter((p) => p.start - 180 >= (spx.t[0] ?? Infinity));
  const events = starts.map((p, i) => ({ day: p.start, days: 730, before: 180, highlight: i === starts.length - 1 }));
  return { chart: eventPathsChart(spx, events, 'Dias desde a tomada de posse', true), notes: ['Linha tracejada: média das tomadas de posse anteriores. A cor: a mais recente.'] };
}

async function partyChangeDistributions(ctx: MetricContext): Promise<MetricOutput> {
  const tr = await monthlyTotalReturn(ctx);
  const events = inaugurations().filter((e) => e.day > tr.t[0]);
  const ret = (keep: (e: (typeof events)[number]) => boolean) => distributionRow(events.filter(keep).map((e) => forwardReturn(tr, e.day, 12)));
  const rows = [
    { label: 'Muda para democrata', values: ret((e) => e.changed && e.to === 'D') },
    { label: 'Muda para republicano', values: ret((e) => e.changed && e.to === 'R') },
    { label: 'Continua o mesmo partido', values: ret((e) => !e.changed) },
  ];
  return { chart: distributionTable(rows, '12 meses') };
}

interface Tenure {
  label: string;
  party: Party;
  start: number;
  end: number;
}

function tenures(today: number): Tenure[] {
  return PRESIDENCIES.map((p, i) => {
    const end = PRESIDENCIES[i + 1]?.start ?? today;
    const open = i === PRESIDENCIES.length - 1 ? ', em curso' : '';
    return { label: `${p.name} (${yearOfDay(p.start)}${open})`, party: p.party, start: p.start, end };
  }).filter((t) => t.end - t.start >= 365);
}

/** Annualised Sharpe of monthly excess returns (over the 10-year rate) between two days. */
async function sharpeBetween(ctx: MetricContext): Promise<(a: number, b: number) => number> {
  const m = await shillerMonthly(ctx);
  const tr = await monthlyTotalReturn(ctx);
  const excess = tr.v.map((v, i) => (i === 0 ? NaN : (v / tr.v[i - 1] - 1) * 100 - m.gs10[i - 1] / 12));
  return (a, b) => {
    const r = excess.filter((x, i) => Number.isFinite(x) && tr.t[i] > a && tr.t[i] <= b);
    return r.length >= 12 ? (mean(r) / std(r)) * Math.sqrt(12) : NaN;
  };
}

async function termSharpes(ctx: MetricContext): Promise<MetricOutput> {
  const sharpe = await sharpeBetween(ctx);
  const list = tenures((await monthlyTotalReturn(ctx)).t.at(-1) ?? 0).map((t) => ({ ...t, s: sharpe(t.start, t.end) })).filter((t) => Number.isFinite(t.s));
  const chart: BarChart = { kind: 'bars', categories: list.map((t) => t.label), series: [{ label: 'Sharpe', values: list.map((t) => t.s) }], format: 'num', colorBy: list.map((t) => partyTone(t.party)) };
  return { chart };
}

/** The regime group (unified or divided) a tenure spent most months in. */
function dominantGroup(t: Tenure): RegimeGroup {
  const counts = new Map<RegimeGroup, number>();
  for (let d = t.start + 15; d < t.end; d += 30) {
    const r = regimeAt(d);
    if (r) counts.set(regimeGroups(r)[1], (counts.get(regimeGroups(r)[1]) ?? 0) + 1);
  }
  return [...counts].sort((a, b) => b[1] - a[1])[0]?.[0] ?? (`${t.party}-divided` as RegimeGroup);
}

async function termSharpeByRegime(ctx: MetricContext): Promise<MetricOutput> {
  const sharpe = await sharpeBetween(ctx);
  const list = tenures((await monthlyTotalReturn(ctx)).t.at(-1) ?? 0).map((t) => ({ party: t.party, group: dominantGroup(t), s: sharpe(t.start, t.end) })).filter((t) => Number.isFinite(t.s));
  const inGroup = (g: RegimeGroup) => list.filter((t) => t.party === g || t.group === g).map((t) => t.s);
  const chart: BarChart = { kind: 'bars', categories: GROUPS.map((g) => REGIME_LABEL[g]), series: [{ label: 'Sharpe médio das presidências', values: GROUPS.map((g) => mean(inGroup(g))) }], format: 'num', colorBy: GROUPS.map((g) => REGIME_TONE[g]) };
  return { chart, stats: [{ label: 'Presidências', value: list.length, format: 'num' }] };
}

async function termZScores(ctx: MetricContext): Promise<MetricOutput> {
  const years = await annualTotalReturns(ctx);
  const rows = [1, 2, 3, 4].map((k) => ({
    label: TERM_LABELS[k - 1],
    values: zScoreRow(years.filter((y) => termYear(y.year) === k).map((y) => y.ret), years.filter((y) => termYear(y.year) !== k).map((y) => y.ret)),
  }));
  return { chart: zScoreTable(rows), notes: [Z_NOTE] };
}

async function recessionTiming(ctx: MetricContext): Promise<MetricOutput> {
  const periods = (await recessionPeriods(ctx)).filter((p) => p.start >= PRESIDENCIES[0].start);
  const months = periods.map((p) => (p.start - termStart(p.start)) / 30.44);
  const chart: BarChart = {
    kind: 'bars',
    categories: periods.map((p) => `${monthLabel(p.start)} · ${presidentAt(p.start)?.name ?? ''}`),
    series: [{ label: 'Meses desde o início do mandato', values: months }],
    format: 'num',
    colorBy: periods.map((p) => partyTone(presidentAt(p.start)?.party ?? 'R')),
  };
  const firstHalf = months.filter((m) => m < 24).length;
  return { chart, stats: [{ label: 'Mediana (meses)', value: quantile(months, 0.5), format: 'num' }, { label: 'Na 1.ª metade do mandato', value: (firstHalf / months.length) * 100, format: 'pct' }] };
}

export const politicsCycleMetrics: MetricDef[] = [
  def('inauguration-event-study', 'O S&P 500 à volta da tomada de posse', SUB, 'O S&P 500 desde 6 meses antes até 2 anos depois de cada tomada de posse desde 1929 (dados diários), como variação desde o dia da posse.', inaugurationStudy),
  def('presidential-party-change-forward-return-distributions', 'Retornos depois de mudar o partido do presidente', SUB, `Distribuição do retorno do S&P 500 nos 12 meses seguintes a cada tomada de posse, separando as que mudaram o partido na Casa Branca. ${MONTHLY_NOTE}`, partyChangeDistributions),
  def('presidential-term-sharpe-ratios', 'Sharpe de cada presidência', SUB, `Retorno mensal do S&P 500 acima da taxa a 10 anos, a dividir pela volatilidade (anualizado), durante cada presidência com pelo menos um ano. Azul: democrata; vermelho: republicano. ${MONTHLY_NOTE}`, termSharpes),
  def('presidential-term-sharpe-by-regime', 'Sharpe médio das presidências por regime', SUB, `Média dos rácios de Sharpe das presidências, agrupadas pelo partido do presidente e pelo regime em que passaram mais tempo (Congresso do mesmo partido ou dividido). ${MONTHLY_NOTE}`, termSharpeByRegime),
  def('presidential-term-z-score-card', 'O ano do mandato faz diferença? (z-scores)', SUB, `Retorno médio de cada ano do mandato presidencial comparado com o dos restantes anos. ${RETURNS_NOTE}`, termZScores),
  def('recession-start-timing-by-presidential-term', 'Em que mês do mandato começam as recessões', 'Recessões', 'Para cada recessão NBER desde 1869, quantos meses tinham passado desde o início do mandato presidencial de 4 anos em curso. Azul: presidente democrata; vermelho: republicano.', recessionTiming),
];
