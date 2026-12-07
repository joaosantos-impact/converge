import type { BarChart } from '../chart-spec';
import { asOf, last, TS } from '../math/time-series';
import { monthLabel } from './helpers';
import type { MetricDef } from './types';

type Maturity = [id: string, label: string];

const NOMINAL: Maturity[] = [
  ['DGS1MO', '1M'], ['DGS3MO', '3M'], ['DGS6MO', '6M'], ['DGS1', '1A'], ['DGS2', '2A'],
  ['DGS5', '5A'], ['DGS7', '7A'], ['DGS10', '10A'], ['DGS20', '20A'], ['DGS30', '30A'],
];
const REAL: Maturity[] = [['DFII5', '5A'], ['DFII7', '7A'], ['DFII10', '10A'], ['DFII20', '20A'], ['DFII30', '30A']];

/** The curve on `day` (as-of each maturity's last value). */
const curveOn = (curves: TS[], day: number) => curves.map((s) => (s.t.length ? asOf(s, day) : NaN));

/** Bars per maturity for today, 6 months ago and a year ago. */
function curveMetric(slug: string, title: string, description: string, maturities: Maturity[], spread: [long: number, short: number, label: string]): MetricDef {
  return {
    slug,
    title,
    category: 'Moeda, banca e finanças',
    subcategory: 'Taxas de juro',
    assets: 'none',
    description,
    async compute(ctx) {
      const curves = await Promise.all(maturities.map(([id]) => ctx.series(`fred.${id}`)));
      const today = Math.max(...curves.map((s) => last(s)?.t ?? -Infinity));
      const when = [today - 365, today - 182, today];
      const chart: BarChart = {
        kind: 'bars',
        categories: maturities.map(([, label]) => label),
        series: when.map((d, i) => ({ label: i === 2 ? `Hoje (${monthLabel(d)})` : monthLabel(d), values: curveOn(curves, d), color: (['muted', 's2', 's1'] as const)[i] })),
        format: 'pct',
      };
      const [long, short, label] = spread;
      return { chart, stats: [{ label, value: asOf(curves[long], today) - asOf(curves[short], today), format: 'pct' }] };
    },
  };
}

export const yieldCurveMetric = curveMetric(
  'yield-curve',
  'Curva de rendimentos do Tesouro',
  'Rendibilidade das obrigações do Tesouro dos EUA por prazo, hoje, há 6 meses e há 1 ano. Uma curva inclinada para baixo (prazos curtos acima dos longos) é uma curva invertida.',
  NOMINAL,
  [7, 1, '10A − 3M'],
);

export const realYieldCurveMetric = curveMetric(
  'real-interest-curve',
  'Curva de taxas de juro reais',
  'Rendibilidade real das obrigações do Tesouro indexadas à inflação (TIPS) por prazo, hoje, há 6 meses e há 1 ano. É o juro acima da inflação que o mercado exige para emprestar ao Estado.',
  REAL,
  [4, 0, '30A − 5A'],
);
