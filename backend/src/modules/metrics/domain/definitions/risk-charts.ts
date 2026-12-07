import type { BarChart, MetricOutput, Pane } from '../chart-spec';
import type { RiskResult } from '../math/risk';
import { last, TS } from '../math/time-series';
import { line, riskColoredPrice } from './helpers';

export const SHORT_HISTORY = 'Histórico insuficiente (menos de 2 anos).';

export const emptyTime = (note = SHORT_HISTORY): MetricOutput => ({ chart: { kind: 'time', xType: 'date', panes: [] }, notes: [note] });
export const emptyBars = (note = SHORT_HISTORY): MetricOutput => ({ chart: { kind: 'bars', categories: [], series: [], format: 'pct' }, notes: [note] });

/** The 0–1 risk on a right axis, over a log price (or another value) on the left. */
export const RISK_AXIS: NonNullable<Pane['right']> = { yScale: 'linear', format: 'risk', yDomain: [0, 1], label: 'Risco' };

/**
 * Price (or another value, named by `label`) and its risk in one plot: price on a
 * log left axis, risk 0–1 on the right. The fitted bands start hidden.
 */
export function riskHistoryOutput(price: TS, r: RiskResult, label = 'Preço'): MetricOutput {
  const pane: Pane = {
    height: 1,
    yScale: 'log',
    format: 'usd',
    yLabel: `${label} (USD)`,
    right: RISK_AXIS,
    series: [
      line(label, price, { color: 's1', width: 1.5 }),
      line('Risco', r.risk, { color: 's8', width: 1.5, axis: 'right' }),
      line('Banda superior', r.upper, { color: 'muted', dash: true, hidden: true }),
      line('Banda inferior', r.lower, { color: 'muted', dash: true, hidden: true }),
    ],
    hlines: [{ y: 0.5, axis: 'right' }],
  };
  return {
    chart: { kind: 'time', xType: 'date', panes: [pane] },
    stats: [
      { label: 'Risco atual', value: last(r.risk)?.v ?? null, format: 'risk' },
      { label, value: last(price)?.v ?? null, format: 'usd' },
    ],
  };
}

/** The price with each day painted by that day's risk. */
export function riskColoredOutput(price: TS, risk: TS): MetricOutput {
  return {
    chart: { kind: 'time', xType: 'date', panes: [{ height: 1, yScale: 'log', format: 'usd', series: [riskColoredPrice('Preço', price, risk)] }] },
    stats: [{ label: 'Risco atual', value: last(risk)?.v ?? null, format: 'risk' }],
  };
}

/** Share of days spent in each 0.1 risk band. */
export function timeInRiskBands(risk: TS, unit = 'Dias'): BarChart {
  const counts = new Array<number>(10).fill(0);
  let n = 0;
  for (const r of risk.v) {
    if (!Number.isFinite(r)) continue;
    counts[Math.min(9, Math.floor(r * 10))]++;
    n++;
  }
  return {
    kind: 'bars',
    categories: counts.map((_, i) => `${(i / 10).toFixed(1)}–${((i + 1) / 10).toFixed(1)}`),
    series: [{ label: unit, values: counts.map((c) => (n ? (c / n) * 100 : null)) }],
    format: 'pct',
    colorBy: counts.map((_, i) => (i + 0.5) / 10),
  };
}
