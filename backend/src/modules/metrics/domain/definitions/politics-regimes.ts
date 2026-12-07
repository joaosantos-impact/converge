import type { BarChart, MetricOutput } from '../chart-spec';
import { yearOfDay } from '../math/calendar';
import { last, mean, quantile, TS } from '../math/time-series';
import { broadControlChanges, forwardReturn, monthlyTotalReturn, PoliticalEvent, zScoreRow } from '../political-events';
import { annualTotalReturns, returnStats, yearsIn } from '../political-returns';
import { Party, presidentAt, REGIME_LABEL, REGIME_TONE } from '../politics';
import { line } from './helpers';
import { def, GROUPS, HORIZON_LABELS, HORIZONS, MONTHLY_NOTE, RETURNS_NOTE, Z_NOTE, zScoreTable } from './politics-helpers';
import type { MetricContext, MetricDef } from './types';

const SUB = 'Regimes políticos';
const PARTY_SERIES: { party: Party; label: string; color: 's1' | 's8' }[] = [
  { party: 'D', label: 'Presidente democrata', color: 's1' },
  { party: 'R', label: 'Presidente republicano', color: 's8' },
];

/** Growth of 1 invested only in the months `inside` accepts (cash at 0% otherwise). */
function sleeve(tr: TS, inside: (day: number) => boolean): TS {
  const v = [1];
  for (let i = 1; i < tr.t.length; i++) v.push(v[i - 1] * (inside(tr.t[i]) ? tr.v[i] / tr.v[i - 1] : 1));
  return { t: tr.t, v };
}

const cagr = (s: TS) => {
  const years = ((last(s)?.t ?? 0) - s.t[0]) / 365.25;
  return ((last(s)?.v ?? NaN) ** (1 / years) - 1) * 100;
};

async function sleeves(ctx: MetricContext): Promise<MetricOutput> {
  const tr = await monthlyTotalReturn(ctx);
  const hold = sleeve(tr, () => true);
  const parts = PARTY_SERIES.map((p) => ({ ...p, s: sleeve(tr, (d) => presidentAt(d)?.party === p.party) }));
  const series = [line('Sempre investido', hold, { color: 'ink' }), ...parts.map((p) => line(`Só com ${p.label.toLowerCase()}`, p.s, { color: p.color, width: 2 }))];
  const stats = [{ label: 'Sempre investido (anualizado)', value: cagr(hold), format: 'pct' as const }, ...parts.map((p) => ({ label: `Só ${p.party === 'D' ? 'democratas' : 'republicanos'} (anualizado)`, value: cagr(p.s), format: 'pct' as const }))];
  return { chart: { kind: 'time', xType: 'date', panes: [{ height: 1, yScale: 'log', format: 'multiple', series }] }, stats };
}

/** Median forward return at each horizon from the given start days. */
const medianForward = (tr: TS, days: number[]) => HORIZONS.map((h) => quantile(days.map((d) => forwardReturn(tr, d, h)).filter(Number.isFinite), 0.5));

async function forwardByRegime(ctx: MetricContext): Promise<MetricOutput> {
  const tr = await monthlyTotalReturn(ctx);
  const series: BarChart['series'] = PARTY_SERIES.map((p) => ({ label: p.label, color: p.color, values: medianForward(tr, tr.t.filter((d) => presidentAt(d)?.party === p.party)) }));
  series.push({ label: 'Todos os meses', color: 'muted', values: medianForward(tr, tr.t) });
  return { chart: { kind: 'bars', categories: HORIZON_LABELS, series, format: 'pct' } };
}

async function exposure(ctx: MetricContext): Promise<MetricOutput> {
  const years = await annualTotalReturns(ctx);
  const rows = GROUPS.map((g) => {
    const n = yearsIn(years, g).length;
    return { label: REGIME_LABEL[g], values: [n, (n / years.length) * 100] };
  });
  return { chart: { kind: 'table', columns: [{ label: 'Anos', format: 'num' }, { label: '% da amostra', format: 'pct' }], rows }, stats: [{ label: 'Anos na amostra', value: years.length, format: 'num' }] };
}

async function excessReturns(ctx: MetricContext): Promise<MetricOutput> {
  const years = await annualTotalReturns(ctx);
  const all = mean(years.map((y) => y.ret));
  const values = GROUPS.map((g) => returnStats(yearsIn(years, g)).mean - all);
  const chart: BarChart = { kind: 'bars', categories: GROUPS.map((g) => REGIME_LABEL[g]), series: [{ label: 'Diferença face à média', values }], format: 'pct', colorBy: GROUPS.map((g) => REGIME_TONE[g]) };
  return { chart, stats: [{ label: 'Média de todos os anos', value: all, format: 'pct' }] };
}

async function returnVsVolatility(ctx: MetricContext): Promise<MetricOutput> {
  const years = await annualTotalReturns(ctx);
  const stats = GROUPS.map((g) => returnStats(yearsIn(years, g)));
  const series: BarChart['series'] = [
    { label: 'Retorno médio', values: stats.map((s) => s.mean), color: 's3' },
    { label: 'Volatilidade (desvio-padrão)', values: stats.map((s) => s.std), color: 's4' },
  ];
  return { chart: { kind: 'bars', categories: GROUPS.map((g) => REGIME_LABEL[g]), series, format: 'pct' } };
}

async function zScoreCard(ctx: MetricContext): Promise<MetricOutput> {
  const years = await annualTotalReturns(ctx);
  const rows = GROUPS.map((g) => {
    const inside = new Set(yearsIn(years, g).map((y) => y.year));
    const split = (keep: boolean) => years.filter((y) => inside.has(y.year) === keep).map((y) => y.ret);
    return { label: REGIME_LABEL[g], values: zScoreRow(split(true), split(false)) };
  });
  return { chart: zScoreTable(rows), notes: [Z_NOTE] };
}

async function broadChangeForward(ctx: MetricContext): Promise<MetricOutput> {
  const tr = await monthlyTotalReturn(ctx);
  const events = broadControlChanges().filter((e) => e.day > tr.t[0]);
  const to = (p: Party) => events.filter((e: PoliticalEvent) => e.to === p).map((e) => e.day);
  const series: BarChart['series'] = PARTY_SERIES.map((p) => ({ label: `Controlo passa para ${p.party === 'D' ? 'democratas' : 'republicanos'}`, color: p.color, values: medianForward(tr, to(p.party)) }));
  const stats = PARTY_SERIES.map((p) => ({ label: `Mudanças para ${p.party === 'D' ? 'democratas' : 'republicanos'}`, value: to(p.party).length, format: 'num' as const }));
  const latest = events[events.length - 1];
  return { chart: { kind: 'bars', categories: HORIZON_LABELS, series, format: 'pct' }, stats, notes: latest ? [`Última mudança: ${yearOfDay(latest.day)}.`] : [] };
}

export const politicsRegimeMetrics: MetricDef[] = [
  def('political-regime-sleeves', 'Investir só com um partido no poder', SUB, `Quanto valeria 1 dólar investido no S&P 500 apenas nos meses com presidente democrata, apenas com presidente republicano, ou sempre. Fora do mercado, o dinheiro fica parado (0%). ${MONTHLY_NOTE}`, sleeves),
  def('forward-returns-by-political-regime', 'Retornos seguintes por partido do presidente', SUB, `Retorno mediano do S&P 500 nos 3, 6, 12 e 24 meses seguintes, partindo de cada mês com presidente democrata ou republicano. ${MONTHLY_NOTE}`, forwardByRegime),
  def('political-regime-exposure-sample', 'Peso de cada regime na amostra', SUB, `Quantos anos completos da amostra caem em cada regime. Regimes com poucos anos dão médias pouco fiáveis. ${RETURNS_NOTE}`, exposure),
  def('political-regime-excess-returns', 'Retorno de cada regime face à média', SUB, `Retorno anual médio de cada regime menos a média de todos os anos, em pontos percentuais. ${RETURNS_NOTE}`, excessReturns),
  def('annual-return-vs-volatility-by-political-regime', 'Retorno e volatilidade por regime', SUB, `Retorno anual médio e desvio-padrão dos retornos anuais em cada regime. ${RETURNS_NOTE}`, returnVsVolatility),
  def('political-regime-z-score-card', 'Os regimes fazem diferença? (z-scores)', SUB, `Para cada regime, o retorno anual médio comparado com o dos restantes anos e se a diferença é estatisticamente relevante. ${RETURNS_NOTE}`, zScoreCard),
  def('broad-control-change-forward-returns', 'Retornos depois de mudar o partido no poder', SUB, `Retorno mediano do S&P 500 depois de o partido que controla pelo menos dois de três (Presidência, Câmara e Senado) mudar. ${MONTHLY_NOTE}`, broadChangeForward),
];
