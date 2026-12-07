'use client';

import { useCallback, useRef } from 'react';
import * as d3 from 'd3';

/** How long a chart takes to draw itself in when it first appears. */
export const CHART_ENTRANCE_MS = 1000;

export function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Where a chart's entrance stands, from 0 (its first draw) to 1 (over, or motion is off).
 * A redraw during the entrance (a resize, the data arriving) carries on from there
 * instead of starting again; redraws after it are instant.
 */
export function useEntrance(ms = CHART_ENTRANCE_MS) {
  const start = useRef<number | null>(null);
  return useCallback(() => {
    if (prefersReducedMotion()) return 1;
    const now = performance.now();
    if (start.current === null) start.current = now;
    return Math.min(1, (now - start.current) / ms);
  }, [ms]);
}

/**
 * The rest of an eased entrance as a d3 transition ease: a transition from the value at
 * `t0` to the end, run with this ease, follows the same curve as one run from the start.
 */
export function restOfEase(t0: number, ease: (t: number) => number = d3.easeCubicOut) {
  const e0 = ease(t0);
  return (u: number) => (ease(t0 + u * (1 - t0)) - e0) / (1 - e0 || 1);
}

/** CSS delay for the i-th of n marks entering one after another, spread over `spanMs`. */
export function stagger(i: number, n: number, spanMs = 400): string {
  return `${Math.round((i / Math.max(1, n - 1)) * spanMs)}ms`;
}
