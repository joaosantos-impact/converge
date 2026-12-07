import type { MetricOutput, TableChart } from '../chart-spec';
import type { TS } from '../math/time-series';
import { Party, presidentAt, RegimeGroup } from '../politics';
import type { MetricContext, MetricDef } from './types';

export const GROUPS: RegimeGroup[] = ['D', 'R', 'D-unified', 'D-divided', 'R-unified', 'R-divided'];
export const RETURNS_NOTE = 'Retorno total anual do S&P 500 (dividendos reinvestidos, dezembro a dezembro, dados de Shiller desde 1871). Cada ano conta para o regime em vigor a 1 de julho.';
export const MONTHLY_NOTE = 'S&P 500 com dividendos reinvestidos (dados mensais de Shiller desde 1871).';
export const COLORS = 'Azul: presidente democrata. Vermelho: presidente republicano.';
export const HORIZONS = [3, 6, 12, 24];
export const HORIZON_LABELS = HORIZONS.map((m) => `${m} meses`);

export function def(slug: string, title: string, subcategory: string, description: string, compute: (ctx: MetricContext) => Promise<MetricOutput>): MetricDef {
  return { slug, title, category: 'Política', subcategory, description, assets: 'none', compute };
}

export const partyTone = (party: Party) => (party === 'D' ? 0 : 1);

/** 0 on Democratic days, 1 on Republican days (for the blue↔red line color). */
export function partyByDay(s: TS): TS {
  return { t: s.t, v: s.t.map((d) => partyTone(presidentAt(d)?.party ?? 'R')) };
}

/** Table of return distributions (one row per group of events). */
export function distributionTable(rows: { label: string; values: (number | null)[] }[], horizon: string): TableChart {
  return {
    kind: 'table',
    columns: [
      { label: 'Casos', format: 'num' }, { label: `Mediana ${horizon}`, format: 'pct' }, { label: `Média ${horizon}`, format: 'pct' },
      { label: 'Positivos', format: 'pct' }, { label: 'Pior', format: 'pct' }, { label: 'Melhor', format: 'pct' },
    ],
    rows,
  };
}

/** Table of z-scores: each group's mean against the rest. */
export function zScoreTable(rows: { label: string; values: (number | null)[] }[]): TableChart {
  return {
    kind: 'table',
    columns: [{ label: 'Anos', format: 'num' }, { label: 'Média', format: 'pct' }, { label: 'Média dos restantes', format: 'pct' }, { label: 'Diferença', format: 'pct' }, { label: 'z', format: 'num' }],
    rows,
  };
}

export const Z_NOTE = 'z = diferença das médias a dividir pelo seu erro-padrão (teste de Welch). Com |z| abaixo de 2, a diferença está dentro do que o acaso explica.';
