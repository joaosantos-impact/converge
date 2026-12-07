'use client';

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import * as d3 from 'd3';
import { formatDay, formatTicks, formatValue, type Line, type TimeChart } from '@/lib/metrics';
import { useChartTheme, type ChartTheme } from './chart-theme';
import { CHART_ENTRANCE_MS, restOfEase, useEntrance } from '@/lib/chart-motion';

const RANGES = [
  { id: '1m', label: '1M', days: 30 },
  { id: '3m', label: '3M', days: 91 },
  { id: '1y', label: '1A', days: 365 },
  { id: '4y', label: '4A', days: 1461 },
  { id: '10y', label: '10A', days: 3652 },
  { id: 'all', label: 'Tudo', days: Infinity },
] as const;
type RangeId = (typeof RANGES)[number]['id'];

const M0 = { top: 6, right: 14, bottom: 26, left: 62 };
/** Room for a right axis's tick labels and the axis names above both axes. */
const M_DUAL = { ...M0, top: 20, right: 46 };
const PANE_GAP = 26;
/** Smallest plot height in fill mode: below it the page scrolls rather than squash the panes. */
const MIN_FILL_HEIGHT = 300;

/** Index of the point closest to x (series x is ascending). */
function nearest(xs: number[], x: number): number {
  if (xs.length === 0) return -1;
  const i = d3.bisectLeft(xs, x);
  if (i <= 0) return 0;
  if (i >= xs.length) return xs.length - 1;
  return x - xs[i - 1] <= xs[i] - x ? i - 1 : i;
}

/** A y scale fitted to the visible part of `series` (or to a fixed domain). */
function fitScale(series: Line[], kind: 'log' | 'linear', domain: [number, number] | undefined, x0: number, top: number, h: number) {
  const log = kind === 'log';
  let lo = Infinity;
  let hi = -Infinity;
  for (const s of series) {
    const a = d3.bisectLeft(s.x, x0);
    for (let i = a; i < s.x.length; i++) {
      for (const v of s.y2 ? [s.y[i], s.y2[i]] : [s.y[i]]) {
        if (v === null || !Number.isFinite(v) || (log && v <= 0)) continue;
        if (v < lo) lo = v;
        if (v > hi) hi = v;
      }
    }
    if ((s.style === 'area' || s.style === 'bars') && !log) {
      lo = Math.min(lo, 0);
      hi = Math.max(hi, 0);
    }
  }
  if (domain) [lo, hi] = domain;
  if (!Number.isFinite(lo)) [lo, hi] = log ? [1, 10] : [0, 1];
  if (lo === hi) [lo, hi] = log ? [lo / 2, hi * 2] : [lo - 1, hi + 1];
  return (log ? d3.scaleLog() : d3.scaleLinear()).domain(domain ? [lo, hi] : log ? [lo / 1.08, hi * 1.08] : [lo - (hi - lo) * 0.04, hi + (hi - lo) * 0.04]).range([top + h, top]);
}

function colorOf(l: Line, th: ChartTheme): string {
  return th.slots[l.color ?? 's1'];
}

/** Log tick values thinned to ≤ 6 readable ticks. */
function yTicks(scale: d3.ScaleContinuousNumeric<number, number>, log: boolean): number[] {
  if (!log) return scale.ticks(5);
  const [a, b] = scale.domain();
  const decades = Math.log10(b / a);
  if (decades > 2.5) {
    const out: number[] = [];
    for (let e = Math.ceil(Math.log10(a)); e <= Math.floor(Math.log10(b)); e++) out.push(10 ** e);
    const step = Math.ceil(out.length / 7);
    return out.filter((_, i) => i % step === 0);
  }
  const all = scale.ticks(6).filter((v) => {
    const m = v / 10 ** Math.floor(Math.log10(v));
    return decades > 1 ? m === 1 || m === 2 || m === 5 : true;
  });
  const step = Math.ceil(all.length / 6);
  return all.filter((_, i) => i % step === 0);
}

interface Hover {
  px: number;
  py: number;
  x: number;
  rows: { pane: number; label: string; color: string; value: string }[];
  marker?: string;
  region?: string;
}

/**
 * Remount (key) when the chart changes so legend toggles reset. With `height="fill"`
 * the plot takes all the height its parent leaves it (the parent must be a flex column
 * with a definite height), instead of a fixed number of pixels.
 */
export function TimeSeriesChart({ chart, height: fixedHeight = 440 }: { chart: TimeChart; height?: number | 'fill' }) {
  const th = useChartTheme();
  const wrapRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const [width, setWidth] = useState(0);
  const fill = fixedHeight === 'fill';
  const M = useMemo(() => (chart.panes.some((p) => p.right) ? M_DUAL : M0), [chart]);
  const [fillHeight, setFillHeight] = useState(0);
  const height = fill ? Math.max(MIN_FILL_HEIGHT, fillHeight) : fixedHeight;
  const [range, setRange] = useState<RangeId>('all');
  const [hover, setHover] = useState<Hover | null>(null);
  const entrance = useEntrance();
  const allSeries = useMemo(() => chart.panes.flatMap((p, pi) => p.series.map((s) => ({ key: `${pi}:${s.label}`, s, pane: pi }))), [chart]);
  const [hidden, setHidden] = useState<Set<string>>(() => new Set(allSeries.filter((x) => x.s.hidden).map((x) => x.key)));

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => {
      setWidth(Math.floor(e.contentRect.width));
      setFillHeight(Math.floor(e.contentRect.height));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const isDate = chart.xType === 'date';

  // x extent over every series (hidden or not), so toggling doesn't shift the axis
  const xExtent = useMemo(() => {
    let lo = Infinity;
    let hi = -Infinity;
    for (const { s } of allSeries) {
      if (s.x.length === 0) continue;
      lo = Math.min(lo, s.x[0]);
      hi = Math.max(hi, s.x[s.x.length - 1]);
    }
    return Number.isFinite(lo) ? [lo, hi] : null;
  }, [allSeries]);

  const geometry = useMemo(() => {
    if (!xExtent || width < 50) return null;
    const days = RANGES.find((r) => r.id === range)!.days;
    const x0 = isDate && Number.isFinite(days) ? Math.max(xExtent[0], xExtent[1] - days) : xExtent[0];
    const x = d3.scaleLinear().domain([x0, xExtent[1]]).range([M.left, width - M.right]);
    const weights = chart.panes.reduce((a, p) => a + p.height, 0);
    const plotH = height - M.top - M.bottom - PANE_GAP * (chart.panes.length - 1);
    let top = M.top;
    const panes = chart.panes.map((p, pi) => {
      const h = Math.max(60, (plotH * p.height) / weights);
      const log = p.yScale === 'log';
      const shown = p.series.filter((s) => !hidden.has(`${pi}:${s.label}`));
      const y = fitScale(shown.filter((s) => s.axis !== 'right'), p.yScale, p.yDomain, x0, top, h);
      const yR = p.right ? fitScale(shown.filter((s) => s.axis === 'right'), p.right.yScale, p.right.yDomain, x0, top, h) : null;
      const g = { p, pi, y, yR, top, h, log };
      top += h + PANE_GAP;
      return g;
    });
    return { x, x0, panes };
  }, [xExtent, width, range, isDate, chart, height, hidden, M]);

  // ── draw ──
  useEffect(() => {
    const svg = d3.select(svgRef.current);
    svg.selectAll('*').remove();
    if (!geometry) return;
    const { x, x0, panes } = geometry;
    const defs = svg.append('defs');
    const clipId = `clip-${Math.random().toString(36).slice(2)}`;
    const t0 = entrance();

    for (const { p, pi, y, yR, top, h, log } of panes) {
      const g = svg.append('g');
      const clip = defs.append('clipPath').attr('id', `${clipId}-${pi}`).append('rect').attr('x', M.left).attr('y', top).attr('width', width - M.left - M.right).attr('height', h);
      revealLeftToRight(clip, width - M.left - M.right, t0);

      // grid + y axis labels
      const ticks = yTicks(y as d3.ScaleContinuousNumeric<number, number>, log);
      const tickLabels = formatTicks(ticks, p.format);
      g.selectAll('line.grid').data(ticks).join('line').attr('x1', M.left).attr('x2', width - M.right).attr('y1', (d) => y(d)).attr('y2', (d) => y(d)).attr('stroke', th.grid).attr('stroke-width', 1);
      g.selectAll('text.yt')
        .data(ticks)
        .join('text')
        .attr('x', M.left - 8)
        .attr('y', (d) => y(d))
        .attr('dy', '0.32em')
        .attr('text-anchor', 'end')
        .attr('fill', th.ink2)
        .attr('font-size', 10.5)
        .style('font-variant-numeric', 'tabular-nums')
        .text((_, i) => tickLabels[i]);
      g.append('line').attr('x1', M.left).attr('x2', width - M.right).attr('y1', top + h).attr('y2', top + h).attr('stroke', th.axis);
      if (yR && p.right) {
        const rt = yTicks(yR as d3.ScaleContinuousNumeric<number, number>, p.right.yScale === 'log');
        const rtLabels = formatTicks(rt, p.right.format);
        const right = p.right;
        g.selectAll('text.yr')
          .data(rt)
          .join('text')
          .attr('x', width - M.right + 8)
          .attr('y', (d) => yR(d))
          .attr('dy', '0.32em')
          .attr('fill', th.ink2)
          .attr('font-size', 10.5)
          .style('font-variant-numeric', 'tabular-nums')
          .text((_, i) => rtLabels[i]);
        if (p.yLabel) g.append('text').attr('x', 4).attr('y', top - 8).attr('fill', th.ink2).attr('font-size', 10.5).text(p.yLabel);
        if (right.label) g.append('text').attr('x', width - 4).attr('y', top - 8).attr('text-anchor', 'end').attr('fill', th.ink2).attr('font-size', 10.5).text(right.label);
      }
      if (p.title) g.append('text').attr('x', M.left).attr('y', top - 8).attr('fill', th.ink2).attr('font-size', 11).attr('font-weight', 500).text(p.title);

      const plot = g.append('g').attr('clip-path', `url(#${clipId}-${pi})`);
      // drawn after the series (its group comes later), so labels with a halo stay readable over the lines
      const overlay = g.append('g').attr('clip-path', `url(#${clipId}-${pi})`);

      // shaded spans (e.g. recessions), behind everything
      for (const r of chart.regions ?? []) {
        if (r.x1 < x0) continue;
        const rx = x(Math.max(r.x0, x0));
        plot.append('rect').attr('x', rx).attr('y', top).attr('width', Math.max(1, x(r.x1) - rx)).attr('height', h).attr('fill', th.ink2).attr('fill-opacity', regionOpacity(th));
      }

      // horizontal bands (e.g. DCA zones on a risk pane), faint near the middle, stronger at the extremes
      for (const b of p.hbands ?? []) {
        const by = b.axis === 'right' && yR ? yR : y;
        const yTop = by(b.y1);
        const yBot = by(b.y0);
        const strength = Math.min(1, Math.abs(b.risk - 0.5) / 0.45);
        plot
          .append('rect')
          .attr('x', M.left)
          .attr('y', yTop + 0.5)
          .attr('width', width - M.left - M.right)
          .attr('height', Math.max(0, yBot - yTop - 1))
          .attr('fill', th.riskLine(b.risk))
          .attr('fill-opacity', bandOpacity(th) * (0.3 + 0.7 * strength));
        if (yBot - yTop >= 11)
          overlay
            .append('text')
            .attr('x', width - M.right - 6)
            .attr('y', (yTop + yBot) / 2)
            .attr('dy', '0.32em')
            .attr('text-anchor', 'end')
            .attr('fill', th.ink2)
            .attr('font-size', 10)
            .attr('stroke', th.surface)
            .attr('stroke-width', 3)
            .attr('paint-order', 'stroke')
            .style('font-variant-numeric', 'tabular-nums')
            .text(b.label);
      }

      // reference lines
      for (const hl of p.hlines ?? []) {
        const hy = hl.axis === 'right' && yR ? yR : y;
        const [d0, d1] = hy.domain();
        if (hl.y < Math.min(d0, d1) || hl.y > Math.max(d0, d1)) continue;
        plot.append('line').attr('x1', M.left).attr('x2', width - M.right).attr('y1', hy(hl.y)).attr('y2', hy(hl.y)).attr('stroke', th.ink2).attr('stroke-opacity', 0.6).attr('stroke-dasharray', '3 3');
        if (hl.label) plot.append('text').attr('x', width - M.right - 4).attr('y', hy(hl.y) - 4).attr('text-anchor', 'end').attr('fill', th.ink2).attr('font-size', 10).text(hl.label);
      }


      // series: bands first, then areas/bars, then lines on top
      const order = (l: Line) => (l.style === 'band' ? 0 : l.style === 'area' || l.style === 'bars' ? 1 : 2);
      const visible = p.series.filter((s) => !hidden.has(`${pi}:${s.label}`)).sort((a, b) => order(a) - order(b));
      for (const s of visible) {
        const onRight = s.axis === 'right' && yR !== null && p.right !== undefined;
        const sy = onRight ? yR : y;
        const slog = onRight ? p.right!.yScale === 'log' : log;
        const sbottom = slog ? top + h : sy(Math.max(sy.domain()[0], Math.min(sy.domain()[1], 0)));
        const a = Math.max(0, d3.bisectLeft(s.x, x0) - 1);
        const idx = d3.range(a, s.x.length).filter((i) => Number.isFinite(s.y[i]) && (!slog || s.y[i] > 0));
        const col = colorOf(s, th);
        if (s.style === 'band' && s.y2) {
          const area = d3
            .area<number>()
            .defined((i) => Number.isFinite(s.y2![i]) && (!slog || s.y2![i] > 0))
            .x((i) => x(s.x[i]))
            .y0((i) => sy(s.y[i]))
            .y1((i) => sy(s.y2![i]));
          plot.append('path').attr('d', area(idx)).attr('fill', col).attr('fill-opacity', s.color === 'muted' || !s.color ? 0.22 : 0.16);
        } else if (s.style === 'area') {
          const area = d3.area<number>().x((i) => x(s.x[i])).y0(sbottom).y1((i) => sy(s.y[i]));
          plot.append('path').attr('d', area(idx)).attr('fill', col).attr('fill-opacity', 0.18);
          plot.append('path').attr('d', d3.line<number>().x((i) => x(s.x[i])).y((i) => sy(s.y[i]))(idx)).attr('fill', 'none').attr('stroke', col).attr('stroke-width', 1.5);
        } else if (s.style === 'bars') {
          const pos: string[] = [];
          const neg: string[] = [];
          const bw = Math.max(1, Math.min(6, ((width - M.left - M.right) / Math.max(1, idx.length)) * 0.7));
          for (const i of idx) {
            const xx = x(s.x[i]);
            const yy = sy(s.y[i]);
            (s.y[i] >= 0 ? pos : neg).push(`M${xx},${sbottom}V${yy}`);
          }
          const tone = s.color && s.color !== 'muted' ? col : null;
          plot.append('path').attr('d', pos.join('')).attr('stroke', tone ?? th.up).attr('stroke-opacity', tone ? 0.8 : 0.55).attr('stroke-width', bw);
          plot.append('path').attr('d', neg.join('')).attr('stroke', tone ?? th.down).attr('stroke-opacity', tone ? 0.8 : 0.55).attr('stroke-width', bw);
        } else if (s.style === 'dots') {
          plot.selectAll(null).data(idx).join('circle').attr('cx', (i) => x(s.x[i])).attr('cy', (i) => sy(s.y[i])).attr('r', 2).attr('fill', col);
        } else if (s.colorBy) {
          // Line painted by a 0–1 value: one path per run of the same color bin.
          const bin = (v: number) => Math.round(v * 20) / 20;
          let run: number[] = [];
          let cur = -1;
          const flush = () => {
            if (run.length > 1) plot.append('path').attr('d', d3.line<number>().x((i) => x(s.x[i])).y((i) => sy(s.y[i]))(run)).attr('fill', 'none').attr('stroke', th.riskLine(cur)).attr('stroke-width', s.width ?? 2).attr('stroke-linejoin', 'round');
          };
          for (const i of idx) {
            const b = bin(s.colorBy[i]);
            if (b !== cur && run.length) {
              run.push(i); // join segments
              flush();
              run = [i];
            } else run.push(i);
            cur = b;
          }
          flush();
        } else {
          const line = d3.line<number>().x((i) => x(s.x[i])).y((i) => sy(s.y[i]));
          plot
            .append('path')
            .attr('d', line(idx))
            .attr('fill', 'none')
            .attr('stroke', col)
            .attr('stroke-width', s.width ?? (s.color === 'muted' ? 1 : 2))
            .attr('stroke-opacity', s.color === 'muted' ? 0.7 : 1)
            .attr('stroke-dasharray', s.dash ? '5 4' : null)
            .attr('stroke-linejoin', 'round');
        }
      }

      // event markers
      const inView = (p.markers ?? []).filter((m) => m.x >= x0).sort((a, b) => a.x - b.x);
      let lastLabelEnd = -Infinity;
      for (const m of inView) {
        const c = m.tone === 'up' ? th.up : m.tone === 'down' ? th.down : th.ink2;
        const mx = x(m.x);
        plot.append('line').attr('x1', mx).attr('x2', mx).attr('y1', top).attr('y2', top + h).attr('stroke', c).attr('stroke-opacity', 0.55).attr('stroke-dasharray', '2 3');
        // Label only when it fits without touching the previous one (the tooltip names every marker).
        const w = m.label.length * 5.6 + 6;
        if (inView.length <= 12 && mx + 3 > lastLabelEnd + 4 && mx + w < width - M.right) {
          plot.append('text').attr('x', mx + 3).attr('y', top + 11).attr('fill', c).attr('font-size', 10).text(m.label);
          lastLabelEnd = mx + w;
        }
      }
    }

    // x axis under the last pane
    const last = panes[panes.length - 1];
    const xa = svg.append('g').attr('transform', `translate(0,${last.top + last.h})`);
    const span = x.domain()[1] - x.domain()[0];
    let xt: number[];
    let fmt: (d: number) => string;
    if (isDate) {
      const d0 = new Date(x.domain()[0] * 864e5);
      const d1 = new Date(x.domain()[1] * 864e5);
      const ticks = span > 1500 ? d3.utcYear.every(span > 4000 ? 2 : 1)!.range(d0, d1) : span > 400 ? d3.utcMonth.every(3)!.range(d0, d1) : d3.utcMonth.every(1)!.range(d0, d1);
      xt = ticks.map((d) => Math.round(d.getTime() / 864e5));
      fmt = span > 1500 ? (d) => formatDay(d, { year: 'numeric' }) : (d) => formatDay(d, { month: 'short', year: '2-digit' });
      const maxTicks = Math.max(2, Math.floor((width - M.left - M.right) / 70));
      const step = Math.ceil(xt.length / maxTicks);
      xt = xt.filter((_, i) => i % step === 0);
    } else {
      xt = x.ticks(Math.max(2, Math.floor((width - M.left - M.right) / 80)));
      fmt = (d) => d.toLocaleString('pt-PT');
    }
    xa.selectAll('text').data(xt).join('text').attr('x', (d) => x(d)).attr('y', 17).attr('text-anchor', 'middle').attr('fill', th.ink2).attr('font-size', 10.5).text(fmt);
    xa.selectAll('line').data(xt).join('line').attr('x1', (d) => x(d)).attr('x2', (d) => x(d)).attr('y1', 0).attr('y2', 4).attr('stroke', th.axis);

    // hover layer
    const cross = svg.append('line').attr('stroke', th.ink2).attr('stroke-opacity', 0.6).attr('y1', panes[0].top).attr('y2', last.top + last.h).style('display', 'none');
    const dots = svg.append('g');
    // The hover area reaches past the plot to the edges of the chart (hit slop): the last
    // point sits on the right border, and a target that ends exactly there is easy to miss.
    // The pointer is clamped to the plot, so anywhere in the margin reads the edge point.
    svg
      .append('rect')
      .attr('x', 0)
      .attr('y', 0)
      .attr('width', Math.max(0, width))
      .attr('height', last.top + last.h + M.bottom)
      .attr('fill', 'transparent')
      .style('cursor', 'crosshair')
      .style('touch-action', 'pan-y')
      .on('pointermove', (ev: PointerEvent) => {
        const [mx, my] = d3.pointer(ev);
        const xv = x.invert(Math.max(M.left, Math.min(width - M.right, mx)));
        let snap = xv;
        let best = Infinity;
        // snap to the nearest real data point among visible series
        for (const { s, key } of allSeries) {
          if (hidden.has(key)) continue;
          const i = nearest(s.x, xv);
          if (i >= 0 && Math.abs(s.x[i] - xv) < best) {
            best = Math.abs(s.x[i] - xv);
            snap = s.x[i];
          }
        }
        cross.style('display', null).attr('x1', x(snap)).attr('x2', x(snap));
        dots.selectAll('*').remove();
        const rows: Hover['rows'] = [];
        for (const { p, pi, y, yR, log } of panes) {
          const isContext = (s: Line) => s.color === 'muted' && s.style === 'line' && !s.hidden;
          const foldMuted = p.series.filter(isContext).length > 3;
          for (const s of p.series) {
            if (hidden.has(`${pi}:${s.label}`)) continue;
            if (foldMuted && isContext(s)) continue;
            const i = nearest(s.x, snap);
            if (i < 0 || Math.abs(s.x[i] - snap) > (s.x.length > 1 ? Math.max(3, (s.x[s.x.length - 1] - s.x[0]) / s.x.length * 2) : 3)) continue;
            const v = s.y[i];
            if (!Number.isFinite(v)) continue;
            const onRight = s.axis === 'right' && yR !== null && p.right !== undefined;
            const sy = onRight ? yR : y;
            const fmt = onRight ? p.right!.format : p.format;
            const slog = onRight ? p.right!.yScale === 'log' : log;
            const col = s.colorBy ? th.riskLine(s.colorBy[i]) : s.style === 'bars' && !s.color ? (v >= 0 ? th.up : th.down) : colorOf(s, th);
            if (s.style === 'band' && s.y2) {
              rows.push({ pane: pi, label: s.label, color: col, value: `${formatValue(v, fmt)} – ${formatValue(s.y2[i], fmt)}` });
              continue;
            }
            const bands = p.hbands?.filter((b) => (b.axis === 'right') === onRight);
            const band = bands?.find((b) => v >= b.y0 && v < b.y1) ?? (v === 1 ? bands?.at(-1) : undefined);
            const extra = s.colorBy && fmt !== 'risk' ? ` · risco ${formatValue(s.colorBy[i], 'risk')}` : band?.hint ? ` · ${band.hint}` : '';
            rows.push({ pane: pi, label: s.label, color: col, value: formatValue(v, fmt) + extra });
            if (!slog || v > 0) dots.append('circle').attr('cx', x(s.x[i])).attr('cy', sy(v)).attr('r', 3.5).attr('fill', col).attr('stroke', th.surface).attr('stroke-width', 2);
          }
        }
        const mk = panes.flatMap(({ p }) => p.markers ?? []).find((m) => Math.abs(x(m.x) - x(snap)) < 4);
        const region = chart.regions?.find((r) => snap >= r.x0 && snap <= r.x1);
        setHover({ px: x(snap), py: my, x: snap, rows, marker: mk?.label, region: region?.label });
      })
      .on('pointerleave', () => {
        cross.style('display', 'none');
        dots.selectAll('*').remove();
        setHover(null);
      });
  }, [geometry, th, width, hidden, allSeries, isDate, chart.regions, M, entrance]);

  const legend = allSeries.length >= 2;
  const legendItems = useMemo(() => buildLegendItems(chart), [chart]);
  const hasRisk = allSeries.some(({ s }) => s.colorBy);
  const toggle = (keys: string[], show: boolean) =>
    setHidden((h) => {
      const n = new Set(h);
      for (const k of keys) {
        if (show) n.delete(k);
        else n.add(k);
      }
      return n;
    });

  if (!xExtent) return <div className="flex h-40 items-center justify-center text-sm text-muted-foreground">Sem dados para mostrar.</div>;

  return (
    <div className={fill ? 'flex min-h-0 flex-1 flex-col' : undefined}>
      <div className="mb-2 flex flex-wrap items-center gap-x-4 gap-y-2">
        {legend && (
          <div className="flex min-w-0 grow basis-64 flex-wrap items-center gap-x-3 gap-y-1">
            {legendItems.map(({ key, s, keys, label }) => {
              const off = keys.every((k) => hidden.has(k));
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => toggle(keys, off)}
                  className={`hit-slop-y flex items-center gap-1.5 text-xs transition-opacity ${off ? 'opacity-40' : ''}`}
                  aria-pressed={!off}
                  title={off ? 'Mostrar' : 'Esconder'}
                >
                  <Swatch s={s} th={th} />
                  <span className="whitespace-nowrap text-foreground/80">{label}</span>
                </button>
              );
            })}
          </div>
        )}
        {!legend && <div className="flex-1" />}
        {chart.regions?.length ? <RegionLegend label={chart.regions[0].label} th={th} /> : null}
        {hasRisk && <RiskScaleLegend th={th} scale={allSeries.find(({ s }) => s.colorBy)?.s.scale} />}
        {isDate && (
          <div className="flex items-center gap-0.5 rounded-sm bg-muted p-0.5" role="group" aria-label="Intervalo">
            {RANGES.filter((r) => !Number.isFinite(r.days) || (xExtent && r.days < xExtent[1] - xExtent[0])).map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={() => setRange(r.id)}
                className={`hit-slop-y rounded-sm px-2 py-0.5 text-xs ${range === r.id ? 'bg-background font-medium text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'}`}
                aria-pressed={range === r.id}
              >
                {r.label}
              </button>
            ))}
          </div>
        )}
      </div>
      <div ref={wrapRef} className={fill ? 'relative min-h-0 w-full flex-1' : 'relative w-full'} style={fill ? { minHeight: MIN_FILL_HEIGHT } : { height }}>
        <svg ref={svgRef} width={width} height={height} className={fill ? 'absolute inset-0 block' : 'block'} role="img" aria-label="Gráfico" />
        {hover && hover.rows.length > 0 && <Tooltip hover={hover} width={width} height={height} isDate={isDate} />}
      </div>
      {chart.xLabel && <p className="mt-1 text-center text-[11px] text-muted-foreground">{chart.xLabel}</p>}
    </div>
  );
}

/** On opening, the series draw themselves from left to right (the clip that bounds them widens). */
function revealLeftToRight(clip: d3.Selection<SVGRectElement, unknown, null, undefined>, full: number, t0: number) {
  if (t0 >= 1) return;
  clip
    .attr('width', full * d3.easeCubicOut(t0))
    .transition()
    .duration((1 - t0) * CHART_ENTRANCE_MS)
    .ease(restOfEase(t0))
    .attr('width', full);
}

type LegendItem = { key: string; s: Line; keys: string[]; label: string };

/**
 * One legend entry per series, except that more than 3 gray (context) series, e.g. past
 * years, or more than 5 series hidden at first, e.g. individual indicators, fold into one.
 */
function buildLegendItems(chart: TimeChart): LegendItem[] {
  const out: LegendItem[] = [];
  chart.panes.forEach((p, pi) => {
    const keyOf = (s: Line) => `${pi}:${s.label}`;
    const offAtFirst = p.series.filter((s) => s.hidden);
    const foldOff = offAtFirst.length > 5 ? offAtFirst : [];
    const muted = p.series.filter((s) => s.color === 'muted' && s.style === 'line' && !foldOff.includes(s));
    const foldMuted = muted.length > 3 ? muted : [];
    if (foldMuted.length) out.push({ key: `${pi}:__muted`, s: muted[0], keys: muted.map(keyOf), label: `${muted[0].label}–${muted[muted.length - 1].label}` });
    if (foldOff.length) out.push({ key: `${pi}:__off`, s: foldOff[0], keys: foldOff.map(keyOf), label: `${foldOff.length} séries individuais` });
    for (const s of p.series) if (!foldMuted.includes(s) && !foldOff.includes(s)) out.push({ key: keyOf(s), s, keys: [keyOf(s)], label: s.label });
  });
  return out;
}

function Swatch({ s, th }: { s: Line; th: ChartTheme }) {
  if (s.colorBy) return <span className="h-2 w-4 rounded-sm" style={{ background: `linear-gradient(90deg, ${th.riskLine(0)}, ${th.riskLine(0.5)}, ${th.riskLine(1)})` }} />;
  const c = th.slots[s.color ?? 's1'];
  if (s.style === 'band' || s.style === 'area') return <span className="h-2.5 w-3 rounded-sm" style={{ background: c, opacity: 0.45 }} />;
  if (s.style === 'bars' && (!s.color || s.color === 'muted')) return <span className="h-2.5 w-3 rounded-sm" style={{ background: `linear-gradient(90deg, ${th.up} 50%, ${th.down} 50%)`, opacity: 0.7 }} />;
  return <span className="h-0.5 w-4 rounded-full" style={{ background: c, opacity: s.dash ? 0.7 : 1 }} />;
}

/** Shaded spans (recessions): faint enough to sit behind the lines, visible on both surfaces. */
function bandOpacity(th: ChartTheme) {
  return th.mode === 'dark' ? 0.3 : 0.2;
}

function regionOpacity(th: ChartTheme) {
  return th.mode === 'dark' ? 0.17 : 0.12;
}

function RegionLegend({ label, th }: { label: string; th: ChartTheme }) {
  return (
    <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
      <span className="h-2.5 w-3 rounded-sm" style={{ background: th.ink2, opacity: regionOpacity(th) * 1.6 }} />
      <span>{label}</span>
    </div>
  );
}

function RiskScaleLegend({ th, scale = ['0', '1 risco'] }: { th: ChartTheme; scale?: [string, string] }) {
  return (
    <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
      <span>{scale[0]}</span>
      <span className="h-1.5 w-20 rounded-full" style={{ background: `linear-gradient(90deg, ${[0, 0.25, 0.5, 0.75, 1].map((v) => th.riskLine(v)).join(',')})` }} />
      <span>{scale[1]}</span>
    </div>
  );
}

/**
 * Kept inside the plot: a tooltip hanging below the card made the page scroll, the
 * scrollbar narrowed the chart, the tooltip moved and the scrollbar went away, in a loop.
 */
function Tooltip({ hover, width, height, isDate }: { hover: Hover; width: number; height: number; isDate: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const top = Math.max(0, hover.py - 20);
  // Its height is only known once drawn: pull it up before paint if it would hang below.
  useLayoutEffect(() => {
    const el = ref.current;
    if (el) el.style.top = `${Math.max(0, Math.min(top, height - el.offsetHeight))}px`;
  }, [top, height, hover]);
  const left = hover.px > width * 0.6;
  return (
    <div
      ref={ref}
      className="pointer-events-none absolute z-10 min-w-[180px] max-w-[300px] rounded-md border border-border bg-popover px-3 py-2 text-xs text-popover-foreground shadow-lg"
      style={{ top, left: left ? undefined : hover.px + 14, right: left ? width - hover.px + 14 : undefined }}
    >
      <div className="mb-1 font-medium">{isDate ? formatDay(hover.x) : `Dia ${hover.x.toLocaleString('pt-PT')}`}</div>
      {hover.marker && <div className="mb-1 text-muted-foreground">{hover.marker}</div>}
      {hover.region && <div className="mb-1 text-muted-foreground">{hover.region}</div>}
      {hover.rows.map((r, i) => (
        <div key={i} className={`flex items-center justify-between gap-3 ${i > 0 && hover.rows[i - 1].pane !== r.pane ? 'mt-1 border-t border-border pt-1' : ''}`}>
          <span className="flex min-w-0 items-center gap-1.5">
            <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: r.color }} />
            <span className="truncate text-muted-foreground">{r.label}</span>
          </span>
          <span className="font-medium tabular-nums">{r.value}</span>
        </div>
      ))}
    </div>
  );
}
