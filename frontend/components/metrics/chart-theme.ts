'use client';

import { useEffect, useState } from 'react';
import { useTheme } from 'next-themes';
import * as d3 from 'd3';
import type { ColorRole } from '@/lib/metrics';

/**
 * Chart colors. Categorical slots s1–s8 in fixed order (validated with the
 * dataviz palette validator against this app's card surfaces), recessive
 * chrome, and a blue ↔ gray ↔ red diverging scale for risk (0 → 1).
 *
 * The chrome (grid, axes, secondary ink, muted lines) uses the same neutrals as
 * the UI tokens in globals.css (blue-tinted in light, pure grays on black in dark), so charts don't sit in a different gray.
 * The risk line's midpoint is a gray with ≥3:1 contrast on the card in both themes:
 * a pale midpoint made mid-risk stretches of a price line fade into the background.
 */
export interface ChartTheme {
  mode: 'light' | 'dark';
  slots: Record<ColorRole, string>;
  grid: string;
  axis: string;
  ink2: string;
  surface: string;
  /** Diverging scale for lines (darker midpoint so a 0.5 line stays visible). */
  riskLine: (v: number) => string;
  /** Diverging scale for fills (pale midpoint). */
  riskFill: (v: number) => string;
  up: string;
  down: string;
}

function diverging(lo: string, mid: string, hi: string) {
  const a = d3.interpolateLab(lo, mid);
  const b = d3.interpolateLab(mid, hi);
  return (v: number) => {
    const x = Math.max(0, Math.min(1, v));
    return x < 0.5 ? a(x * 2) : b((x - 0.5) * 2);
  };
}

const LIGHT: ChartTheme = {
  mode: 'light',
  slots: {
    s1: '#257de0', s2: '#f47230', s3: '#00b894', s4: '#f2a600', s5: '#ee7fac', s6: '#008a17', s7: '#6a4ce2', s8: '#ec4647',
    ink: '#1d2633', ink2: '#627084', muted: '#9aa5b1',
  },
  grid: '#e6eaef',
  axis: '#c5cdd6',
  ink2: '#627084',
  surface: '#fcfdfd',
  riskLine: diverging('#1f6fd1', '#7f8995', '#e03b3c'),
  riskFill: diverging('#1f6fd1', '#edf0f3', '#e03b3c'),
  up: '#257de0',
  down: '#ec4647',
};

const DARK: ChartTheme = {
  mode: 'dark',
  slots: {
    s1: '#338ced', s2: '#e76624', s3: '#00a888', s4: '#d28e05', s5: '#e24d8b', s6: '#0aac23', s7: '#9887ef', s8: '#eb6263',
    ink: '#f2f2f2', ink2: '#8f8f8f', muted: '#5e5e5e',
  },
  grid: '#1c1c1c',
  axis: '#383838',
  ink2: '#8f8f8f',
  surface: '#0a0a0a',
  riskLine: diverging('#3a8fef', '#8a8a8a', '#eb6263'),
  riskFill: diverging('#2f7fd8', '#2a2a2a', '#e25556'),
  up: '#338ced',
  down: '#eb6263',
};

export function useChartTheme(): ChartTheme {
  const { resolvedTheme } = useTheme();
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    queueMicrotask(() => setMounted(true));
  }, []);
  return mounted && resolvedTheme === 'dark' ? DARK : LIGHT;
}
