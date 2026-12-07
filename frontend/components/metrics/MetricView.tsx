'use client';

import { useMemo } from 'react';
import { formatDay, formatValue, type Chart, type Stat } from '@/lib/metrics';
import { chartInEur, statsInEur } from '@/lib/fx';
import { useEuro } from '@/hooks/use-euro';
import { TimeSeriesChart } from './TimeSeriesChart';
import { HeatmapChart } from './HeatmapChart';
import { BarsChart } from './BarsChart';
import { TableChartView } from './TableChartView';
import { MapChart } from './MapChart';

/**
 * One chart of any kind. `height="fill"` lets a time chart take the height its parent
 * leaves it (a flex column); other kinds keep their natural size and scroll inside.
 */
export function ChartView({ chart: raw, chartKey, height }: { chart: Chart; chartKey: string; height?: number | 'fill' }) {
  const fx = useEuro();
  const chart = useMemo(() => (fx ? chartInEur(raw, fx) : raw), [raw, fx]);
  if (chart.kind === 'time') return <TimeSeriesChart key={chartKey} chart={chart} height={height ?? Math.min(560, 260 + chart.panes.length * 110)} />;
  const body = chart.kind === 'heatmap' ? <HeatmapChart chart={chart} /> : chart.kind === 'table' ? <TableChartView chart={chart} /> : chart.kind === 'map' ? <MapChart chart={chart} /> : <BarsChart chart={chart} />;
  return height === 'fill' ? <div className="min-h-0 flex-1 overflow-auto">{body}</div> : body;
}

export function StatTiles({ stats: raw, asOf }: { stats?: Stat[]; asOf?: number | null }) {
  const fx = useEuro();
  const stats = fx ? statsInEur(raw, fx) : raw;
  if (!stats?.length && !asOf) return null;
  return (
    <div className="flex flex-wrap gap-x-8 gap-y-3">
      {stats?.map((s) => (
        <div key={s.label}>
          <div className="text-[11px] text-muted-foreground">{s.label}</div>
          <div className="text-lg font-semibold tabular-nums">{formatValue(s.value, s.format)}</div>
        </div>
      ))}
      {asOf ? (
        <div>
          <div className="text-[11px] text-muted-foreground">Dados até</div>
          <div className="text-lg font-semibold tabular-nums">{formatDay(asOf)}</div>
        </div>
      ) : null}
    </div>
  );
}
