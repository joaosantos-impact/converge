import type { BarChart, MetricOutput } from '../chart-spec';
import { asOf, from, last, lagDays, TS, zip } from '../math/time-series';
import { line } from './helpers';
import { recessionRegions, yoy } from './macro-helpers';
import type { MetricContext, MetricDef } from './types';

/**
 * Approximate contributions of each CPI group to headline inflation: the
 * group's change times its relative importance in the CPI (BLS, December 2024).
 * Weights drift over time, so the parts do not add up exactly to the total.
 */
const WEIGHTS = { food: 13.555, energy: 6.384, coreGoods: 18.926, coreServices: 61.135, shelter: 35.442 };
const IDS = { food: 'CPIUFDSL', energy: 'CPIENGSL', coreGoods: 'CUSR0000SACL1E', coreServices: 'CUSR0000SASLE', shelter: 'CUSR0000SAH1' };
const GROUPS = [
  { key: 'food', label: 'Alimentação', color: 's3' },
  { key: 'energy', label: 'Energia', color: 's4' },
  { key: 'coreGoods', label: 'Bens sem alimentação e energia', color: 's7' },
  { key: 'shelter', label: 'Habitação (shelter)', color: 's2' },
  { key: 'otherServices', label: 'Outros serviços', color: 's1' },
] as const;
const NOTE = 'Aproximação: variação de cada grupo vezes o seu peso no CPI (pesos do BLS de dezembro de 2024). "Outros serviços" são os serviços sem energia menos a habitação.';

type Changes = Record<keyof typeof IDS, TS>;
type Group = (typeof GROUPS)[number]['key'];

const scale = (s: TS, w: number) => ({ t: s.t, v: s.v.map((x) => (x * w) / 100) });

/** Contribution of every group, in percentage points, from per-group changes. */
function contributions(ch: Changes): Record<Group, TS> {
  const part = (k: keyof typeof IDS) => scale(ch[k], WEIGHTS[k]);
  return {
    food: part('food'),
    energy: part('energy'),
    coreGoods: part('coreGoods'),
    shelter: part('shelter'),
    otherServices: zip(part('coreServices'), part('shelter'), (a, b) => a - b),
  };
}

async function changes(ctx: MetricContext, f: (s: TS) => TS): Promise<Changes> {
  const entries = await Promise.all(Object.entries(IDS).map(async ([k, id]) => [k, f(await ctx.series(`fred.${id}`))] as const));
  return Object.fromEntries(entries) as Changes;
}

/** Monthly % change, annualised by ×12 (a simple approximation, fine for small changes). */
const momAnnualised = (s: TS) => zip(s, lagDays(s, 28), (a, b) => (a / b - 1) * 1200);

async function latestContributions(ctx: MetricContext): Promise<MetricOutput> {
  const [month, year] = await Promise.all([changes(ctx, momAnnualised).then(contributions), changes(ctx, yoy).then(contributions)]);
  const day = last(month.food)?.t ?? 0;
  const pick = (c: Record<Group, TS>) => GROUPS.map((g) => asOf(c[g.key], day));
  const chart: BarChart = {
    kind: 'bars',
    categories: GROUPS.map((g) => g.label),
    series: [{ label: 'Último mês (anualizado)', values: pick(month), color: 's1' }, { label: 'Últimos 12 meses', values: pick(year), color: 's2' }],
    format: 'pct',
  };
  const headline = asOf(yoy(await ctx.series('fred.CPIAUCSL')), day);
  return { chart, stats: [{ label: 'Inflação CPI (12 meses)', value: headline, format: 'pct' }, { label: 'Soma das contribuições (12 meses)', value: pick(year).reduce((a, b) => a + b, 0), format: 'pct' }], notes: [NOTE] };
}

async function yoyContributions(ctx: MetricContext): Promise<MetricOutput> {
  const start = Date.UTC(2000, 0, 1) / 864e5;
  const c = contributions(await changes(ctx, yoy));
  const series = GROUPS.map((g) => line(g.label, from(c[g.key], start), { color: g.color }));
  series.push(line('Inflação CPI', from(yoy(await ctx.series('fred.CPIAUCSL')), start), { color: 'ink', width: 2 }));
  const panes = [{ height: 1, yScale: 'linear' as const, format: 'pct' as const, series, hlines: [{ y: 0 }] }];
  const stats = GROUPS.map((g) => ({ label: g.label, value: last(c[g.key])?.v ?? null, format: 'pct' as const }));
  return { chart: { kind: 'time', xType: 'date', panes, regions: await recessionRegions(ctx) }, stats, notes: [NOTE] };
}

export const inflationContributionMetrics: MetricDef[] = [
  { slug: 'consumer-price-index-contributions-per-category', title: 'Contribuições para o CPI por categoria', category: 'Preços', subcategory: 'Índices de preços', assets: 'none', description: 'Quanto cada grupo de preços contribuiu para a inflação no último mês (anualizado) e nos últimos 12 meses, em pontos percentuais.', compute: latestContributions },
  { slug: 'inflation-contributions-per-category', title: 'Contribuições para a inflação anual por categoria', category: 'Preços', subcategory: 'Inflação', assets: 'none', description: 'A inflação anual do CPI decomposta nas contribuições de alimentação, energia, bens, habitação e outros serviços, desde 2000.', compute: yoyContributions },
];
