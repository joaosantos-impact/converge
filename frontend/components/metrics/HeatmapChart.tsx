'use client';

import { useState } from 'react';
import { formatValue, type HeatmapChart as Heatmap } from '@/lib/metrics';
import { useChartTheme } from './chart-theme';
import { stagger } from '@/lib/chart-motion';

/** Returns table: blue for gains, red for losses, pale gray at zero; values printed in each cell. */
export function HeatmapChart({ chart }: { chart: Heatmap }) {
  const th = useChartTheme();
  const [hover, setHover] = useState<{ r: number; c: number } | null>(null);
  const flat = chart.values.flat().filter((v): v is number => v !== null && Number.isFinite(v));
  const sorted = flat.map(Math.abs).sort((a, b) => a - b);
  // Saturate at the 90th percentile of |value| so one outlier month doesn't wash out the rest.
  const cap = sorted.length ? sorted[Math.floor(sorted.length * 0.9)] || 1 : 1;
  const fill = (v: number) => th.riskFill(0.5 - Math.max(-1, Math.min(1, v / cap)) / 2);
  const textOn = (v: number) => (Math.abs(v) / cap > 0.55 ? '#ffffff' : undefined);

  return (
    <div className="overflow-x-auto">
      <table className="w-full border-separate text-xs tabular-nums" style={{ borderSpacing: 2 }}>
        <thead>
          <tr>
            <th className="w-12" />
            {chart.cols.map((c, ci) => (
              <th key={c} className={`px-1 py-1 text-center font-medium ${hover?.c === ci ? 'text-foreground' : 'text-muted-foreground'}`}>
                {c}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {chart.rows.map((r, ri) => (
            <tr key={r}>
              <th className={`pr-2 text-right font-medium ${hover?.r === ri ? 'text-foreground' : 'text-muted-foreground'}`}>{r}</th>
              {chart.cols.map((c, ci) => {
                const v = chart.values[ri][ci];
                const ok = v !== null && Number.isFinite(v);
                return (
                  <td
                    key={c}
                    onMouseEnter={() => setHover({ r: ri, c: ci })}
                    onMouseLeave={() => setHover(null)}
                    title={ok ? `${c} ${r}: ${formatValue(v, chart.format)}` : undefined}
                    className="chart-fade h-7 min-w-[46px] rounded-[3px] px-1 text-center"
                    style={{
                      background: ok ? fill(v) : 'transparent',
                      color: ok ? textOn(v) : undefined,
                      outline: hover && hover.r === ri && hover.c === ci ? `2px solid ${th.slots.ink}` : undefined,
                      outlineOffset: -1,
                      animationDelay: stagger(ri + ci, chart.rows.length + chart.cols.length - 1, 500),
                    }}
                  >
                    {ok ? formatValue(v, chart.format, true) : ''}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
