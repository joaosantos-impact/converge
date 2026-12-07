import { dayToIso, isoToDay } from '../../../market-data/domain/days';
import { HALVINGS, cycleBottoms, cycleTops } from '../math/cycles';
import { asOf, cummax, last, lagDays, mean, quantile, TS, zip } from '../math/time-series';
import type { Line } from '../chart-spec';
import { line, monthLabel } from './helpers';
import type { MetricDef } from './types';

const CAT = 'Preço';
const SUB = 'Retorno (ROI)';
const MONTHS = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
const SLOTS = ['s1', 's2', 's3', 's4', 's5', 's6', 's7', 's8'] as const;

function year(d: number) {
  return Number(dayToIso(d).slice(0, 4));
}
function month(d: number) {
  return Number(dayToIso(d).slice(5, 7)) - 1;
}

/** Close of the last day of each period → % return vs the previous period's close. */
export function periodReturns(p: TS, key: (d: number) => string): Map<string, number> {
  const closes = new Map<string, number>();
  const order: string[] = [];
  p.t.forEach((d, i) => {
    const k = key(d);
    if (!closes.has(k)) order.push(k);
    closes.set(k, p.v[i]);
  });
  const out = new Map<string, number>();
  for (let i = 1; i < order.length; i++) out.set(order[i], (closes.get(order[i])! / closes.get(order[i - 1])! - 1) * 100);
  return out;
}

/** Overlay of price paths aligned on anchor days: x = days since anchor, y = multiple of the anchor price. */
export function alignedPaths(p: TS, anchors: { t: number; label: string }[], horizon: number): Line[] {
  return anchors.map((a, k) => {
    const base = asOf(p, a.t);
    const x: number[] = [];
    const y: number[] = [];
    p.t.forEach((d, i) => {
      if (d >= a.t && d - a.t <= horizon) {
        x.push(d - a.t);
        y.push(p.v[i] / base);
      }
    });
    return { label: a.label, x, y, style: 'line', color: SLOTS[k % SLOTS.length] } as Line;
  });
}

export const roiMetrics: MetricDef[] = [
  {
    slug: 'running-roi',
    title: 'ROI acumulado (janela móvel)',
    category: CAT,
    subcategory: SUB,
    assets: 'crypto-tradfi',
    description: 'Retorno de comprar há 1 ano (e há 4 anos) e vender em cada dia.',
    async compute(ctx) {
      const p = await ctx.price(ctx.asset);
      const roi = (days: number) => zip(p, lagDays(p, days), (a, b) => (a / b - 1) * 100);
      const r1 = roi(365);
      return {
        chart: {
          kind: 'time',
          xType: 'date',
          panes: [
            { height: 1, yScale: 'linear', format: 'pct', series: [line('ROI 1 ano', r1, { color: 's1' }), line('ROI 4 anos', roi(1461), { color: 's2', hidden: true })], hlines: [{ y: 0 }] },
          ],
        },
        stats: [{ label: 'ROI 1 ano', value: last(r1)?.v ?? null, format: 'pct' }],
      };
    },
  },
  {
    slug: 'monthly-returns',
    title: 'Retornos mensais',
    category: CAT,
    subcategory: SUB,
    assets: 'crypto-tradfi',
    description: 'Retorno de cada mês (fecho do último dia contra o fecho do mês anterior). Azul para meses positivos, vermelho para negativos.',
    async compute(ctx) {
      const p = await ctx.price(ctx.asset);
      const r = periodReturns(p, (d) => dayToIso(d).slice(0, 7));
      const years = [...new Set(p.t.map(year))].sort((a, b) => b - a);
      return {
        chart: {
          kind: 'heatmap',
          rows: years.map(String),
          cols: MONTHS,
          values: years.map((y) => MONTHS.map((_, m) => r.get(`${y}-${String(m + 1).padStart(2, '0')}`) ?? null)),
          format: 'pct',
        },
      };
    },
  },
  {
    slug: 'quarterly-returns',
    title: 'Retornos trimestrais',
    category: CAT,
    subcategory: SUB,
    assets: 'crypto-tradfi',
    description: 'Retorno de cada trimestre.',
    async compute(ctx) {
      const p = await ctx.price(ctx.asset);
      const r = periodReturns(p, (d) => `${year(d)}-Q${Math.floor(month(d) / 3) + 1}`);
      const years = [...new Set(p.t.map(year))].sort((a, b) => b - a);
      const qs = ['Q1', 'Q2', 'Q3', 'Q4'];
      return { chart: { kind: 'heatmap', rows: years.map(String), cols: qs, values: years.map((y) => qs.map((q) => r.get(`${y}-${q}`) ?? null)), format: 'pct' } };
    },
  },
  {
    slug: 'monthly-average-roi',
    title: 'Retorno médio por mês do ano',
    category: CAT,
    subcategory: SUB,
    assets: 'crypto-tradfi',
    description: 'Média e mediana dos retornos de cada mês do calendário, em todos os anos do histórico.',
    async compute(ctx) {
      const p = await ctx.price(ctx.asset);
      const r = periodReturns(p, (d) => dayToIso(d).slice(0, 7));
      const byMonth: number[][] = MONTHS.map(() => []);
      for (const [k, v] of r) byMonth[Number(k.slice(5, 7)) - 1].push(v);
      const median = (a: number[]) => {
        const s = [...a].sort((x, y) => x - y);
        return s.length ? (s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2) : null;
      };
      return {
        chart: {
          kind: 'bars',
          categories: MONTHS,
          series: [
            { label: 'Média', values: byMonth.map((a) => (a.length ? mean(a) : null)), color: 's1' },
            { label: 'Mediana', values: byMonth.map(median), color: 's2' },
          ],
          format: 'pct',
        },
      };
    },
  },
  {
    slug: 'average-daily-returns',
    title: 'Retorno médio por dia da semana',
    category: CAT,
    subcategory: SUB,
    assets: 'crypto-tradfi',
    description: 'Retorno diário médio de cada dia da semana (UTC), em todo o histórico.',
    async compute(ctx) {
      const p = await ctx.price(ctx.asset);
      const days = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'];
      const acc: number[][] = days.map(() => []);
      for (let i = 1; i < p.t.length; i++) {
        if (p.t[i] - p.t[i - 1] !== 1) continue;
        const dow = (new Date(p.t[i] * 864e5).getUTCDay() + 6) % 7; // Monday = 0
        acc[dow].push((p.v[i] / p.v[i - 1] - 1) * 100);
      }
      return { chart: { kind: 'bars', categories: days, series: [{ label: 'Retorno médio', values: acc.map((a) => (a.length ? mean(a) : null)), color: 's1' }], format: 'pct' } };
    },
  },
  {
    slug: 'year-to-date-roi',
    title: 'ROI desde o início do ano',
    category: CAT,
    subcategory: SUB,
    assets: 'crypto-tradfi',
    description:
      'O percurso de cada ano a partir de 1 de janeiro, como múltiplo do preço de fecho do ano anterior (1× = sem variação). O ano atual a azul, a mediana dos anos anteriores a laranja, os anos passados a cinzento.',
    async compute(ctx) {
      const p = await ctx.price(ctx.asset);
      const current = year(last(p)?.t ?? 0);
      const paths = yearPaths(p);
      const past = [...paths.entries()].filter(([y]) => y !== current);
      const series: Line[] = past.map(([y, s]) => ({ label: String(y), x: s.x, y: s.y, style: 'line', color: 'muted', width: 1 }));
      series.push(line('Mediana dos anos anteriores', medianPath(past.map(([, s]) => s)), { color: 's2' }));
      const cur = paths.get(current);
      if (cur) series.push({ label: String(current), x: cur.x, y: cur.y, style: 'line', color: 's1', width: 2.5 });
      return {
        chart: { kind: 'time', xType: 'days', xLabel: 'Dias desde 1 de janeiro', panes: [{ height: 1, yScale: 'log', format: 'multiple', series, hlines: [{ y: 1 }] }] },
        stats: [{ label: `${current} até hoje`, value: cur ? (cur.y[cur.y.length - 1] - 1) * 100 : null, format: 'pct' }],
      };
    },
  },
  {
    slug: 'roi-after-cycle-bottom',
    title: 'ROI depois do fundo de ciclo',
    category: CAT,
    subcategory: SUB,
    assets: 'btc',
    description: 'Cada ciclo do BTC desde o seu fundo, como múltiplo do preço no fundo. Permite comparar o ciclo atual com os anteriores.',
    async compute(ctx) {
      const p = await ctx.price('btc');
      const anchors = cycleBottoms(p).map((a) => ({ t: a.t, label: `Fundo ${monthLabel(a.t)}` }));
      return { chart: { kind: 'time', xType: 'days', xLabel: 'Dias desde o fundo', panes: [{ height: 1, yScale: 'log', format: 'multiple', series: alignedPaths(p, anchors, 1500), hlines: [{ y: 1 }] }] } };
    },
  },
  {
    slug: 'roi-after-cycle-peak',
    title: 'ROI depois do topo de ciclo',
    category: CAT,
    subcategory: SUB,
    assets: 'btc',
    description: 'Cada ciclo do BTC desde o seu topo, como múltiplo do preço no topo. Mostra a profundidade e a duração de cada mercado em baixa.',
    async compute(ctx) {
      const p = await ctx.price('btc');
      const anchors = cycleTops(p).map((a) => ({ t: a.t, label: `Topo ${monthLabel(a.t)}` }));
      return { chart: { kind: 'time', xType: 'days', xLabel: 'Dias desde o topo', panes: [{ height: 1, yScale: 'log', format: 'multiple', series: alignedPaths(p, anchors, 1100), hlines: [{ y: 1 }] }] } };
    },
  },
  {
    slug: 'roi-after-halving',
    title: 'ROI depois do halving',
    category: CAT,
    subcategory: SUB,
    assets: 'btc',
    description: 'O preço do BTC depois de cada halving, como múltiplo do preço no dia do halving.',
    async compute(ctx) {
      const p = await ctx.price('btc');
      const anchors = HALVINGS.map((t) => ({ t, label: `Halving ${dayToIso(t).slice(0, 4)}` }));
      return { chart: { kind: 'time', xType: 'days', xLabel: 'Dias desde o halving', panes: [{ height: 1, yScale: 'log', format: 'multiple', series: alignedPaths(p, anchors, 1460), hlines: [{ y: 1 }] }] } };
    },
  },
  {
    slug: 'price-drawdown-ath',
    title: 'Queda desde o máximo histórico',
    category: CAT,
    subcategory: 'Outros',
    assets: 'crypto-tradfi',
    description: 'Quanto o preço está abaixo do máximo histórico até essa data.',
    async compute(ctx) {
      const p = await ctx.price(ctx.asset);
      const dd = zip(p, cummax(p), (a, b) => (a / b - 1) * 100);
      return {
        chart: { kind: 'time', xType: 'date', panes: [{ height: 1, yScale: 'linear', format: 'pct', series: [line('Queda desde o máximo', dd, { style: 'area', color: 's8' })] }] },
        stats: [{ label: 'Hoje', value: last(dd)?.v ?? null, format: 'pct' }],
      };
    },
  },
];

type YearPath = { x: number[]; y: number[] };

/** Each year as days since 1 January and a multiple of the previous year's close. */
function yearPaths(p: TS): Map<number, YearPath> {
  const paths = new Map<number, YearPath>();
  for (const y of new Set(p.t.map(year))) {
    const start = isoToDay(`${y}-01-01`);
    const base = asOf(p, start - 1);
    if (!Number.isFinite(base)) continue; // year without a prior close
    const path: YearPath = { x: [], y: [] };
    p.t.forEach((d, i) => {
      if (year(d) !== y) return;
      path.x.push(d - start);
      path.y.push(p.v[i] / base);
    });
    paths.set(y, path);
  }
  return paths;
}

/** Median of the paths on each day of the year, where at least 3 have a value. */
function medianPath(paths: YearPath[]): TS {
  const t = Array.from({ length: 365 }, (_, i) => i);
  const v = t.map((d) => {
    const values = paths.map((s) => s.y[s.x.indexOf(d)]).filter((x) => x !== undefined);
    return values.length >= 3 ? quantile(values, 0.5) : NaN;
  });
  return { t, v };
}
