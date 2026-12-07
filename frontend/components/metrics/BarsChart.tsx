'use client';

import { useState } from 'react';
import * as d3 from 'd3';
import { formatTicks, formatValue, type BarChart } from '@/lib/metrics';
import { useChartTheme } from './chart-theme';
import { stagger } from '@/lib/chart-motion';

/**
 * Vertical bars for few categories; horizontal bars (sorted list) when there are many
 * (e.g. risk per coin), so every label stays readable.
 */
export function BarsChart({ chart }: { chart: BarChart }) {
  const th = useChartTheme();
  const [hover, setHover] = useState<number | null>(null);
  const many = chart.categories.length > 14;
  const values = chart.series.flatMap((s) => s.values).filter((v): v is number => v !== null && Number.isFinite(v));
  const max = Math.max(0, ...values);
  const min = Math.min(0, ...values);
  const span = max - min || 1;
  const colorFor = (si: number, i: number, v: number) => {
    if (chart.colorBy) return th.riskLine(chart.colorBy[i]);
    const s = chart.series[si];
    if (chart.series.length === 1 && !s.color) return v >= 0 ? th.up : th.down;
    return th.slots[s.color ?? 's1'];
  };

  const legend = chart.series.length >= 2 && (
    <div className="mb-2 flex flex-wrap gap-3">
      {chart.series.map((s) => (
        <span key={s.label} className="flex items-center gap-1.5 text-xs text-foreground/80">
          <span className="h-2.5 w-3 rounded-sm" style={{ background: th.slots[s.color ?? 's1'] }} />
          {s.label}
        </span>
      ))}
    </div>
  );

  if (many) {
    return (
      <div>
        {legend}
        <div className="gap-x-8 sm:columns-2">
          {chart.categories.map((c, i) => {
            const v = chart.series[0].values[i];
            const ok = v !== null && Number.isFinite(v);
            // Bars grow from zero: right for positive values, left for negative ones.
            const zero = (-min / span) * 100;
            const w = ok ? (Math.abs(v) / span) * 100 : 0;
            const left = ok && v < 0 ? zero - w : zero;
            return (
              <div key={c} className="mb-1 flex break-inside-avoid items-center gap-2 text-xs" onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)}>
                <span className={`w-14 shrink-0 text-right font-medium ${hover === i ? 'text-foreground' : 'text-muted-foreground'}`}>{c}</span>
                <span className="relative h-3.5 flex-1">
                  {min < 0 && <span className="absolute inset-y-[-2px] w-px bg-muted-foreground/50" style={{ left: `${zero}%` }} />}
                  <span
                    className={`chart-grow-x absolute inset-y-0 ${ok && v < 0 ? 'rounded-l-[4px]' : 'rounded-r-[4px]'}`}
                    style={{
                      left: `${left}%`,
                      width: `${Math.max(w, 0.5)}%`,
                      background: ok ? colorFor(0, i, v) : 'transparent',
                      transformOrigin: ok && v < 0 ? 'right' : 'left',
                      animationDelay: stagger(i, chart.categories.length, 500),
                    }}
                  />
                </span>
                <span className="w-12 shrink-0 text-right tabular-nums">{formatValue(v, chart.format)}</span>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  const n = chart.series.length;
  const ticks = d3.ticks(min, max, 4);
  const tickLabels = formatTicks(ticks, chart.format);
  const lo = Math.min(min, ticks[0] ?? min);
  const hi = Math.max(max, ticks[ticks.length - 1] ?? max);
  const range = hi - lo || 1;
  const pct = (v: number) => ((hi - v) / range) * 100; // distance from the top, in %
  return (
    <div>
      {legend}
      <div className="flex">
        <div className="relative mr-2 h-64 w-12 shrink-0 pt-5">
          <div className="relative h-full">
            {ticks.map((t, i) => (
              <span key={t} className="absolute right-0 -translate-y-1/2 text-[10.5px] tabular-nums text-muted-foreground" style={{ top: `${pct(t)}%` }}>
                {tickLabels[i]}
              </span>
            ))}
          </div>
        </div>
        <div className="min-w-0 flex-1">
          <div className="h-64 pt-5">
            <div className="relative flex h-full items-stretch gap-2">
              {ticks.map((t) => (
                <div key={t} className={`pointer-events-none absolute inset-x-0 border-t ${t === 0 ? 'border-muted-foreground/50' : 'border-border/70'}`} style={{ top: `${pct(t)}%` }} />
              ))}
              {chart.categories.map((c, i) => (
                <div key={c} className="relative flex flex-1 flex-col" onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)}>
                  <div className="relative flex flex-1 gap-[2px]">
                    {chart.series.map((s, si) => {
                      const v = s.values[i];
                      const ok = v !== null && Number.isFinite(v);
                      return (
                        <div key={s.label} className="relative flex-1">
                          {ok && (
                            <div
                              className={`chart-grow-y absolute inset-x-0 ${v >= 0 ? 'rounded-t-[4px]' : 'rounded-b-[4px]'}`}
                              style={{
                                top: `${pct(Math.max(v, 0))}%`,
                                height: `${(Math.abs(v) / range) * 100}%`,
                                background: colorFor(si, i, v),
                                transformOrigin: v >= 0 ? 'bottom' : 'top',
                                animationDelay: stagger(i, chart.categories.length, 350),
                              }}
                            />
                          )}
                        </div>
                      );
                    })}
                  </div>
                  {hover === i && (
                    <div className="pointer-events-none absolute -top-1 left-1/2 z-10 -translate-x-1/2 -translate-y-full whitespace-nowrap rounded-md border border-border bg-popover px-2.5 py-1.5 text-xs shadow-lg">
                      <div className="font-medium">{c}</div>
                      {chart.series.map((s) => (
                        <div key={s.label} className="flex justify-between gap-3">
                          {n > 1 && <span className="text-muted-foreground">{s.label}</span>}
                          <span className="tabular-nums">{formatValue(s.values[i], chart.format)}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
          <div className="mt-1 flex gap-2">
            {chart.categories.map((c) => (
              <span key={c} title={c} className="line-clamp-2 flex-1 text-center text-[11px] leading-tight text-muted-foreground">
                {c}
              </span>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
