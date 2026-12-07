'use client';

import { useId } from 'react';
import type { MetricPreview } from '@/lib/metrics';
import { useChartTheme, type ChartTheme } from './chart-theme';

const W = 240;
const H = 56;

/**
 * A metric's thumbnail on the index page: a sparkline for time series, a row of
 * bars for bar charts and maps, a small shaded grid for heatmaps and tables.
 * No axes or labels: the card's title and headline number say what it is.
 */
export function MetricThumb({ preview, className }: { preview: MetricPreview | undefined; className?: string }) {
  const th = useChartTheme();
  return (
    <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className={className} aria-hidden>
      {preview?.shape === 'line' && <Sparkline preview={preview} th={th} />}
      {preview?.shape === 'bars' && <MiniBars values={preview.values} colors={preview.colors} th={th} />}
      {preview?.shape === 'grid' && preview.grid && <MiniGrid grid={preview.grid} th={th} />}
      {(!preview || preview.shape === 'none') && <line x1={0} x2={W} y1={H - 1} y2={H - 1} stroke={th.grid} strokeWidth={1} vectorEffect="non-scaling-stroke" />}
    </svg>
  );
}

function Sparkline({ preview, th }: { preview: MetricPreview; th: ChartTheme }) {
  const id = useId();
  const { values, colors, domain } = preview;
  const useLog = !!preview.log && !domain && values.every((v) => v === null || v > 0);
  const f = (v: number) => (useLog ? Math.log(v) : v);
  const ys = values.filter((v): v is number => v !== null).map(f);
  if (ys.length < 2) return null;
  const [lo, hi] = domain ?? [Math.min(...ys), Math.max(...ys)];
  const span = hi - lo || 1;
  const pts = values.map((v, i) => (v === null ? null : [(i / (values.length - 1)) * W, H - 3 - ((f(v) - lo) / span) * (H - 6)] as const));
  const line = pts.reduce((d, p, i) => (p ? `${d}${d && pts[i - 1] ? 'L' : 'M'}${p[0].toFixed(1)},${p[1].toFixed(1)}` : d), '');
  const firstX = pts.find(Boolean)![0];
  const lastX = [...pts].reverse().find(Boolean)![0];
  const fill = colors ? th.ink2 : th.slots.s1;
  return (
    <>
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={fill} stopOpacity={colors ? 0.12 : 0.22} />
          <stop offset="1" stopColor={fill} stopOpacity={0} />
        </linearGradient>
      </defs>
      <path d={`${line}L${lastX},${H}L${firstX},${H}Z`} fill={`url(#${id})`} />
      {colors ? (
        pts.map((p, i) => {
          const q = pts[i - 1];
          return p && q ? <line key={i} x1={q[0]} y1={q[1]} x2={p[0]} y2={p[1]} stroke={th.riskLine(colors[i] ?? 0.5)} strokeWidth={1.5} strokeLinecap="round" vectorEffect="non-scaling-stroke" /> : null;
        })
      ) : (
        <path d={line} fill="none" stroke={th.slots.s1} strokeWidth={1.5} vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
      )}
    </>
  );
}

function MiniBars({ values, colors, th }: { values: (number | null)[]; colors?: (number | null)[]; th: ChartTheme }) {
  const color = (v: number, i: number) => (colors ? th.riskLine(colors[i] ?? 0.5) : v >= 0 ? th.up : th.down);
  const ok = values.filter((v): v is number => v !== null);
  if (ok.length === 0) return null;
  const max = Math.max(0, ...ok);
  const min = Math.min(0, ...ok);
  const span = max - min || 1;
  const zero = 2 + (max / span) * (H - 4);
  const step = W / values.length;
  const gap = Math.min(2, step * 0.25);
  return (
    <>
      {values.map((v, i) =>
        v === null ? null : (
          <rect key={i} x={i * step + gap / 2} width={step - gap} y={v >= 0 ? zero - (v / span) * (H - 4) : zero} height={Math.max(1, (Math.abs(v) / span) * (H - 4))} fill={color(v, i)} rx={1} />
        ),
      )}
    </>
  );
}

/** Each column shaded by its own scale (columns of a table can have different units). */
function MiniGrid({ grid, th }: { grid: (number | null)[][]; th: ChartTheme }) {
  const cols = Math.max(...grid.map((r) => r.length));
  if (cols === 0) return null;
  const colMax = Array.from({ length: cols }, (_, c) => Math.max(...grid.map((r) => Math.abs(r[c] ?? 0))) || 1);
  const cw = W / cols;
  const rh = H / grid.length;
  return (
    <>
      {grid.flatMap((row, r) =>
        row.map((v, c) => (
          <rect key={`${r}-${c}`} x={c * cw + 1} y={r * rh + 1} width={cw - 2} height={rh - 2} rx={1}
            fill={v === null ? th.grid : v >= 0 ? th.up : th.down} fillOpacity={v === null ? 1 : 0.15 + 0.85 * (Math.abs(v) / colMax[c])} />
        )),
      )}
    </>
  );
}
