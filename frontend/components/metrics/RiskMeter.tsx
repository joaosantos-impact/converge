'use client';

import type { ReactNode } from 'react';
import { formatValue } from '@/lib/metrics';
import { useChartTheme } from './chart-theme';

export function riskWord(v: number | null): string {
  if (v === null) return 'sem dados';
  if (v < 0.2) return 'muito baixo';
  if (v < 0.4) return 'baixo';
  if (v < 0.6) return 'neutro';
  if (v < 0.8) return 'alto';
  return 'muito alto';
}

/** Thin 0–1 bar painted with the risk scale. */
export function RiskMeter({ value }: { value: number | null }) {
  const th = useChartTheme();
  return (
    <div className="relative h-1.5 w-full rounded-full bg-muted" aria-hidden>
      {value !== null && <div className="chart-grow-x absolute inset-y-0 left-0 origin-left rounded-full" style={{ width: `${Math.max(2, value * 100)}%`, background: th.riskLine(value) }} />}
    </div>
  );
}

/** A risk value with its word, inline (chart titles, section headers). */
export function RiskInline({ value, className = 'text-sm' }: { value: number | null; className?: string }) {
  return (
    <span className="inline-flex items-baseline gap-1.5">
      <span className={`font-semibold tabular-nums ${className}`}>{formatValue(value, 'risk')}</span>
      <span className="text-xs font-normal normal-case tracking-normal text-muted-foreground">{riskWord(value)}</span>
    </span>
  );
}

/** Side-panel group title with the group's risk on the right ("PREÇO … 0,07 muito baixo"). */
export function RiskGroupHeader({ label, value, extra }: { label: ReactNode; value?: number | null; extra?: ReactNode }) {
  return (
    <h2 className="flex items-baseline justify-between gap-3 px-0.5 text-xs font-medium uppercase tracking-wider text-muted-foreground">
      <span className="flex items-center gap-1.5">{label}</span>
      <span className="flex items-baseline gap-2 text-foreground">
        {extra}
        {value !== undefined && <RiskInline value={value} />}
      </span>
    </h2>
  );
}
