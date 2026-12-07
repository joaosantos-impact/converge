import type { MetricOutput } from '../chart-spec';
import { asOf, last, logReturns, TS } from '../math/time-series';
import { monthLabel, riskColoredPrice } from './helpers';
import type { MetricContext, MetricDef } from './types';

/**
 * Business-cycle phases from the OECD composite leading indicator (amplitude
 * adjusted, 100 = long-term trend): above or below trend, rising or falling
 * over 3 months. Each phase is painted on the 0–1 blue ↔ red scale.
 */
const PHASES = [
  { name: 'Expansão', paint: 0 },
  { name: 'Recuperação', paint: 0.3 },
  { name: 'Abrandamento', paint: 0.7 },
  { name: 'Contração', paint: 1 },
] as const;

type PhaseIndex = 0 | 1 | 2 | 3;

function phaseOf(level: number, change: number): PhaseIndex {
  if (level >= 100) return change >= 0 ? 0 : 2;
  return change >= 0 ? 1 : 3;
}

/** Phase per month (index into PHASES), from the 3-month change of the CLI. */
export function cyclePhases(cli: TS): TS {
  const t: number[] = [];
  const v: number[] = [];
  for (let i = 3; i < cli.t.length; i++) {
    t.push(cli.t[i]);
    v.push(phaseOf(cli.v[i], cli.v[i] - cli.v[i - 3]));
  }
  return { t, v };
}

const paintOf = (phases: TS, days: number[]): TS => ({ t: days, v: days.map((d) => PHASES[asOf(phases, d) as PhaseIndex]?.paint ?? NaN) });

/** Annualised S&P 500 return over the days spent in each phase. */
function returnsByPhase(spx: TS, phases: TS) {
  const r = logReturns(spx);
  return PHASES.map((p, k) => {
    const inPhase = r.t.map((d, i) => (asOf(phases, d) === k ? r.v[i] : NaN)).filter(Number.isFinite);
    return { label: `S&P 500 em ${p.name.toLowerCase()} (anualizado)`, value: inPhase.length > 250 ? (Math.exp((inPhase.reduce((a, b) => a + b, 0) / inPhase.length) * 365) - 1) * 100 : null, format: 'pct' as const };
  });
}

function currentPhaseNote(phases: TS): string {
  const now = last(phases);
  if (!now) return 'Sem dados do indicador avançado.';
  let i = phases.t.length - 1;
  while (i > 0 && phases.v[i - 1] === now.v) i--;
  return `Fase atual: ${PHASES[now.v as PhaseIndex].name} (desde ${monthLabel(phases.t[i])}).`;
}

async function businessCycles(ctx: MetricContext): Promise<MetricOutput> {
  const [cli, spx] = await Promise.all([ctx.series('fred.USALOLITOAASTSAM'), ctx.price('gspc')]);
  const phases = cyclePhases(cli);
  const since = phases.t[0] ?? 0;
  const spxSince = { t: spx.t.filter((d) => d >= since), v: spx.v.filter((_, i) => spx.t[i] >= since) };
  const panes = [
    { height: 3, yScale: 'log' as const, format: 'usd' as const, series: [riskColoredPrice('S&P 500', spxSince, paintOf(phases, spxSince.t), ['expansão', 'contração'])] },
    { height: 2, yScale: 'linear' as const, format: 'num' as const, title: 'Indicador avançado da OCDE (100 = tendência)', series: [riskColoredPrice('CLI', cli, paintOf(phases, cli.t), ['expansão', 'contração'])], hlines: [{ y: 100 }] },
  ];
  const legend = 'Cores: azul = expansão, azul claro = recuperação, vermelho claro = abrandamento, vermelho = contração.';
  return { chart: { kind: 'time', xType: 'date', panes }, stats: returnsByPhase(spxSince, phases), notes: [currentPhaseNote(phases), legend] };
}

export const businessCycleMetric: MetricDef = {
  slug: 'itc-business-cycles',
  title: 'Ciclos económicos',
  category: 'Moeda, banca e finanças',
  subcategory: 'Recessões',
  assets: 'none',
  description:
    'Fases do ciclo económico dos EUA a partir do indicador avançado da OCDE: expansão (acima da tendência e a subir), abrandamento (acima e a descer), contração (abaixo e a descer) e recuperação (abaixo e a subir), medindo a direção em 3 meses. ' +
    'O S&P 500 aparece pintado pela fase de cada dia, e em cima o retorno anualizado em cada fase. O indicador é revisto e publicado com atraso, por isso as fases passadas são uma leitura em retrospetiva.',
  compute: businessCycles,
};
