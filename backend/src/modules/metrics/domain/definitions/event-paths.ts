import type { Line, TimeChart } from '../chart-spec';
import { pathFrom } from '../math/events';
import { asOf, mean, TS } from '../math/time-series';
import { line, monthLabel } from './helpers';

export interface PathEvent {
  /** Day the path starts (x = 0). */
  day: number;
  /** How many days to follow it. */
  days: number;
  /** Days to show before the event (negative x). */
  before?: number;
  /** Highlight this one (e.g. the latest or the one still open). */
  highlight?: boolean;
}

/** % paths of `s` from each event, aligned on the event day: past ones gray, highlighted ones in color. */
export function eventPathsChart(s: TS, events: PathEvent[], xLabel: string, withAverage = false): TimeChart {
  const paths = events.map((e) => pathFrom(s, e.day, e.days, e.before));
  const series: Line[] = events.map((e, i) => {
    const path = paths[i];
    return e.highlight ? line(monthLabel(e.day), path, { color: 's1', width: 2.5 }) : line(monthLabel(e.day), path, { color: 'muted' });
  });
  series.sort((a, b) => Number(a.color === 's1') - Number(b.color === 's1'));
  if (withAverage) series.push(line('Média', averagePath(paths.filter((_, i) => !events[i].highlight)), { color: 'ink', width: 2.5, dash: true }));
  return {
    kind: 'time',
    xType: 'days',
    xLabel,
    panes: [{ height: 1, yScale: 'linear', format: 'pct', series, hlines: [{ y: 0 }] }],
  };
}

/** Mean of aligned paths, every 7 days, over the offsets most paths cover. */
export function averagePath(paths: TS[]): TS {
  const full = paths.filter((p) => p.t.length > 1);
  if (!full.length) return { t: [], v: [] };
  const start = Math.max(...full.map((p) => p.t[0]));
  const end = Math.min(...full.map((p) => p.t[p.t.length - 1]));
  const t: number[] = [];
  const v: number[] = [];
  for (let k = start; k <= end; k += 7) {
    t.push(k);
    v.push(mean(full.map((p) => asOf(p, k))));
  }
  return { t, v };
}
