/**
 * Per-state labour data (FRED, 50 states and DC): reading the panel, the
 * Sahm rule per state, counts of states meeting a condition, and the latest
 * cross-section for maps.
 */
import { STATE_SERIES, US_STATES, UsState } from '../../market-data/domain/us-states';
import { asOf, last, lowerBound, sma, TS } from './math/time-series';
import type { MetricContext } from './definitions/types';

export type StateKind = keyof typeof STATE_SERIES;

export interface StateData {
  state: UsState;
  s: TS;
}

/** Asset ids of the per-state charts ("us-ca"), alphabetical by state name. */
export const STATE_ASSET_IDS = US_STATES.map((st) => `us-${st.code.toLowerCase()}`);

export function stateOfAsset(id: string): UsState | undefined {
  return id.startsWith('us-') ? US_STATES.find((st) => st.code === id.slice(3).toUpperCase()) : undefined;
}

export async function stateSeries(ctx: MetricContext, state: UsState, kind: StateKind): Promise<TS> {
  return ctx.series(`fred.${state.code}${kind}`);
}

export async function statePanel(ctx: MetricContext, kind: StateKind): Promise<StateData[]> {
  return Promise.all(US_STATES.map(async (state) => ({ state, s: await stateSeries(ctx, state, kind) })));
}

/** Panel transformed state by state (e.g. 4-week average, year-over-year). */
export const mapPanel = (panel: StateData[], f: (s: TS) => TS): StateData[] => panel.map((d) => ({ state: d.state, s: f(d.s) }));

/**
 * Sahm rule on a monthly unemployment rate: the 3-month average minus the
 * lowest 3-month average of the previous 12 months, in percentage points.
 */
export function sahmRule(ur: TS): TS {
  const avg = sma(ur, 3);
  const v = avg.v.map((x, i) => {
    let low = Infinity;
    for (let k = Math.max(0, i - 12); k < i; k++) if (Number.isFinite(avg.v[k])) low = Math.min(low, avg.v[k]);
    return Number.isFinite(x) && low < Infinity && i >= 12 ? x - low : NaN;
  });
  return { t: avg.t, v };
}

/** The value about a year earlier: same week for weekly data (364 days), same month for monthly. */
const yearAgo = (s: TS, i: number) => (s.t[i] - 358 >= s.t[0] ? asOf(s, s.t[i] - 358) : NaN);

/** Change against a year earlier, in points. */
export const changeOverYear = (s: TS): TS => ({ t: s.t, v: s.v.map((x, i) => x - yearAgo(s, i)) });

/** Change against a year earlier, in %. */
export const pctOverYear = (s: TS): TS => ({ t: s.t, v: s.v.map((x, i) => (x / yearAgo(s, i) - 1) * 100) });

/** How many states pass `test` on each day of the grid (value as of that day, if no older than `maxAge`). */
export function countStates(panel: StateData[], test: (v: number) => boolean, maxAge = 40): TS {
  const grid = panel.find((d) => d.s.t.length)?.s.t ?? [];
  const v = grid.map((day) => panel.filter((d) => passesOn(d.s, day, maxAge, test)).length);
  return { t: grid, v };
}

function passesOn(s: TS, day: number, maxAge: number, test: (v: number) => boolean): boolean {
  const k = lowerBound(s.t, day + 1) - 1;
  return k >= 0 && day - s.t[k] <= maxAge && Number.isFinite(s.v[k]) && test(s.v[k]);
}

/** Latest value of every state, all on the most recent common date (as-of). */
export function latestCrossSection(panel: StateData[]): { day: number; rows: { state: UsState; v: number }[] } {
  const day = Math.max(...panel.map((d) => last(d.s)?.t ?? -Infinity));
  const rows = panel.map((d) => ({ state: d.state, v: asOf(d.s, day) }));
  return { day, rows };
}
