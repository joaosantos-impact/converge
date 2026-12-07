import type { MetricOutput, TableChart } from '../chart-spec';
import { cycleBottoms, TOP_WINDOWS, windowExtremes } from '../math/cycles';
import { supertrend } from '../math/supertrend';
import { asOf, last, mean, sma, TS } from '../math/time-series';
import { line, monthLabel, riskColoredPrice } from './helpers';
import type { AssetScope, MetricContext, MetricDef } from './types';

const CAT = 'Preço';
const MA_DAYS = [20, 50, 100, 200, 350];

function def(slug: string, title: string, subcategory: string, assets: AssetScope, description: string, compute: (ctx: MetricContext) => Promise<MetricOutput>): MetricDef {
  return { slug, title, category: CAT, subcategory, assets, description, compute };
}

async function maStrength(ctx: MetricContext): Promise<MetricOutput> {
  const p = await ctx.price(ctx.asset);
  const mas = MA_DAYS.map((n) => sma(p, n));
  const count: TS = { t: p.t, v: p.v.map((v, i) => (mas.every((m) => Number.isFinite(m.v[i])) ? mas.filter((m) => v > m.v[i]).length : NaN)) };
  const strength: TS = { t: p.t, v: count.v.map((c) => 1 - c / MA_DAYS.length) };
  const panes = [
    { height: 3, yScale: 'log' as const, format: 'usd' as const, series: [riskColoredPrice('Preço', p, strength, ['acima de todas as médias', 'abaixo de todas'])] },
    { height: 1, yScale: 'linear' as const, format: 'num' as const, title: 'Médias abaixo do preço', series: [line('Médias abaixo do preço', count, { style: 'bars', color: 's1' })], yDomain: [0, 5] as [number, number] },
  ];
  return { chart: { kind: 'time', xType: 'date', panes }, stats: [{ label: 'Médias abaixo do preço hoje (de 5)', value: last(count)?.v ?? null, format: 'num' }] };
}

/** For each day, the price of the latest cycle top before it. */
function previousTopLevel(p: TS, tops: { t: number; v: number }[]): TS {
  return { t: p.t, v: p.t.map((d) => [...tops].reverse().find((top) => top.t < d - 180)?.v ?? NaN) };
}

async function smaTopBreakout(ctx: MetricContext): Promise<MetricOutput> {
  const p = await ctx.price(ctx.asset);
  const sma20w = sma(p, 140);
  const level = previousTopLevel(p, windowExtremes(p, TOP_WINDOWS, 'max'));
  const markers = p.t.filter((d, i) => i > 0 && sma20w.v[i] > level.v[i] && !(sma20w.v[i - 1] > level.v[i - 1])).map((x) => ({ x, label: 'Média de 20 semanas acima do topo anterior', tone: 'up' as const }));
  const series = [line('Topo do ciclo anterior', level, { color: 's8', dash: true }), line('Média de 20 semanas', sma20w, { color: 's1' }), line('Preço', p, { color: 'ink' })];
  return { chart: { kind: 'time', xType: 'date', panes: [{ height: 1, yScale: 'log', format: 'usd', series, markers }] }, stats: [{ label: 'Quebras', value: markers.length, format: 'num' }] };
}

async function supertrendMetric(ctx: MetricContext): Promise<MetricOutput> {
  const p = await ctx.price(ctx.asset);
  const st = supertrend(p);
  const paint: TS = { t: p.t, v: st.direction.map((d) => (d === 1 ? 0 : 1)) };
  const series = [line('Preço', p, { color: 'ink' }), riskColoredPrice('Supertrend', st.line, paint, ['alta', 'baixa'])];
  const now = st.direction[st.direction.length - 1];
  let i = st.direction.length - 1;
  while (i > 0 && st.direction[i - 1] === now) i--;
  return { chart: { kind: 'time', xType: 'date', panes: [{ height: 1, yScale: 'log', format: 'usd', series }] }, notes: [`Tendência atual: ${now === 1 ? 'alta' : 'baixa'} desde ${monthLabel(p.t[i] ?? 0)}. Azul: alta; vermelho: baixa.`] };
}

const BENFORD = [1, 2, 3, 4, 5, 6, 7, 8, 9].map((d) => Math.log10(1 + 1 / d) * 100);

const firstDigit = (x: number) => Number(Math.abs(x).toExponential()[0]);

async function benford(ctx: MetricContext): Promise<MetricOutput> {
  const p = await ctx.price(ctx.asset);
  const digits = p.v.filter((v) => v > 0).map(firstDigit);
  const observed = [1, 2, 3, 4, 5, 6, 7, 8, 9].map((d) => (digits.filter((x) => x === d).length / digits.length) * 100);
  const deviation = mean(observed.map((o, i) => Math.abs(o - BENFORD[i])));
  return {
    chart: { kind: 'bars', categories: ['1', '2', '3', '4', '5', '6', '7', '8', '9'], series: [{ label: 'Preços do histórico', values: observed, color: 's1' }, { label: 'Lei de Benford', values: BENFORD, color: 'muted' }], format: 'pct' },
    stats: [{ label: 'Desvio médio face a Benford (p.p.)', value: deviation, format: 'num' }],
    notes: ['Primeiro dígito do preço de cada dia. Séries que crescem várias ordens de grandeza tendem a seguir a lei de Benford.'],
  };
}

/** Round levels 1, 2 and 5 × 10^k between the lowest and highest price. */
function milestones(p: TS): number[] {
  const lo = Math.min(...p.v);
  const hi = Math.max(...p.v);
  const out: number[] = [];
  for (let k = Math.floor(Math.log10(lo)); k <= Math.ceil(Math.log10(hi)); k++) for (const m of [1, 2, 5]) if (m * 10 ** k > lo && m * 10 ** k <= hi) out.push(m * 10 ** k);
  return out;
}

function milestoneRow(p: TS, level: number, previous: number | null): { label: string; values: (number | null)[]; first: number } {
  const ups = p.t.filter((_, i) => i > 0 && p.v[i] >= level && p.v[i - 1] < level);
  const first = ups[0] ?? p.t[0];
  return { label: `$${level.toLocaleString('pt-PT')} (${monthLabel(first)})`, values: [previous === null ? null : first - previous, ups.length, (last(p)?.v ?? 0) / level], first };
}

async function milestoneCrossings(ctx: MetricContext): Promise<MetricOutput> {
  const p = await ctx.price(ctx.asset);
  let previous: number | null = null;
  const rows = milestones(p).map((level) => {
    const r = milestoneRow(p, level, previous);
    previous = r.first;
    return { label: r.label, values: r.values };
  });
  const chart: TableChart = { kind: 'table', columns: [{ label: 'Dias desde o nível anterior', format: 'num' }, { label: 'Vezes que cruzou para cima', format: 'num' }, { label: 'Preço de hoje / nível', format: 'multiple' }], rows: rows.reverse() };
  return { chart, notes: ['Entre parênteses, o mês em que o preço fechou pela primeira vez acima de cada nível.'] };
}

async function cyclesDeviation(ctx: MetricContext): Promise<MetricOutput> {
  const p = await ctx.price('btc');
  const bottoms = cycleBottoms(p);
  const current = bottoms.at(-1);
  if (!current) return { chart: { kind: 'time', xType: 'days', panes: [] } };
  const logMultiple = (b: { t: number; v: number }, x: number) => Math.log(asOf(p, b.t + x) / b.v);
  const span = (last(p)?.t ?? current.t) - current.t;
  const xs = Array.from({ length: Math.floor(span / 7) + 1 }, (_, k) => k * 7);
  const dev = xs.map((x) => (Math.exp(logMultiple(current, x) - mean(bottoms.slice(0, -1).map((b) => logMultiple(b, x)))) - 1) * 100);
  const s: TS = { t: xs, v: dev };
  return {
    chart: { kind: 'time', xType: 'days', xLabel: `Dias desde o fundo de ${monthLabel(current.t)}`, panes: [{ height: 1, yScale: 'linear', format: 'pct', series: [line('Ciclo atual face à média dos anteriores', s, { color: 's1' })], hlines: [{ y: 0 }] }] },
    stats: [{ label: 'Hoje', value: last(s)?.v ?? null, format: 'pct' }],
  };
}

export const priceSignalMetrics: MetricDef[] = [
  def('color-coded-moving-average-strength', 'Força face às médias móveis', 'Médias móveis', 'crypto-tradfi', 'O preço pintado pelo número de médias móveis (20, 50, 100, 200 e 350 dias) que estão abaixo dele: azul quando está acima de todas, vermelho quando está abaixo de todas.', maStrength),
  def('sma-cycle-top-breakout', 'Média de 20 semanas acima do topo anterior', 'Médias móveis', 'crypto', 'Marca os dias em que a média móvel de 20 semanas ultrapassa o preço do topo do ciclo anterior. Historicamente, essa quebra confirmou o início da fase de subida forte do ciclo.', smaTopBreakout),
  def('supertrend', 'Supertrend', 'Momento', 'crypto', 'Indicador de tendência: uma linha 3 "intervalos médios" (ATR de 10 dias, calculado com fechos) abaixo do preço numa subida e acima numa descida. Muda de lado quando o preço a cruza.', supertrendMetric),
  def('benfords-law', 'Lei de Benford', 'Outros', 'crypto-tradfi', 'Frequência do primeiro dígito dos preços diários, comparada com a lei de Benford (o 1 aparece em cerca de 30% dos casos, o 9 em menos de 5%).', benford),
  def('price-milestone-crossings', 'Marcos de preço', 'Outros', 'crypto', 'Cada nível redondo de preço (1, 2 e 5 vezes uma potência de 10): quando foi ultrapassado pela primeira vez, quanto tempo depois do anterior e quantas vezes foi cruzado para cima.', milestoneCrossings),
  def('cycles-deviation', 'Desvio do ciclo atual', 'Outros', 'btc', 'O ciclo atual do BTC (múltiplo do fundo) comparado com a média geométrica dos ciclos anteriores no mesmo número de dias desde o fundo (a média geométrica evita que o primeiro ciclo, de ganhos muito maiores, domine). Acima de 0, o ciclo atual vai à frente.', cyclesDeviation),
];

