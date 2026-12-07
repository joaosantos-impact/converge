'use client';

import { useEffect, useMemo, useState } from 'react';
import * as d3 from 'd3';
import { feature } from 'topojson-client';
import type { Topology, GeometryCollection } from 'topojson-specification';
import type { Feature, Geometry } from 'geojson';
import { formatTicks, formatValue, type MapChart as MapSpec } from '@/lib/metrics';
import { useChartTheme, type ChartTheme } from './chart-theme';

type Shape = Feature<Geometry, { name?: string }>;

const WIDTH = 960;
const HEIGHT: Record<MapSpec['map'], number> = { 'us-states': 560, world: 500 };
/** Antarctica takes a lot of space and has no data. */
const HIDDEN = new Set(['010']);

async function loadShapes(map: MapSpec['map']): Promise<Shape[]> {
  const topo = (map === 'us-states' ? await import('us-atlas/states-10m.json') : await import('world-atlas/countries-110m.json')).default as unknown as Topology;
  const object = (map === 'us-states' ? topo.objects.states : topo.objects.countries) as GeometryCollection<{ name?: string }>;
  const fc = feature(topo, object) as unknown as { features: Shape[] };
  return fc.features.filter((f) => !HIDDEN.has(String(f.id)));
}

/** Map id of a shape; a few disputed areas in world-atlas have none, so fall back to the name. */
const shapeId = (s: Shape) => String(s.id ?? s.properties?.name ?? '');

function useShapes(map: MapSpec['map']) {
  const [shapes, setShapes] = useState<Shape[] | null>(null);
  useEffect(() => {
    let live = true;
    void loadShapes(map).then((s) => live && setShapes(s));
    return () => {
      live = false;
    };
  }, [map]);
  return shapes;
}

/** Maps a value to the 0–1 position on the blue ↔ gray ↔ red scale. */
function scalePosition(chart: MapSpec): (v: number) => number {
  const values = chart.areas.map((a) => a.value).filter((v): v is number => v !== null && Number.isFinite(v));
  const sign = chart.higherIsBetter ? -1 : 1;
  if (chart.mid !== undefined) {
    const mid = chart.mid;
    const devs = values.map((v) => Math.abs(v - mid)).sort((a, b) => a - b);
    const cap = chart.legend ? 1 : devs[Math.floor(devs.length * 0.9)] || 1;
    return (v) => 0.5 + (sign * Math.max(-1, Math.min(1, (v - mid) / cap))) / 2;
  }
  const lo = d3.quantile(values, 0.05) ?? 0;
  const hi = d3.quantile(values, 0.95) ?? 1;
  return (v) => 0.5 + (sign * Math.max(0, Math.min(1, (v - lo) / (hi - lo || 1)))) / 2;
}

export function MapChart({ chart }: { chart: MapSpec }) {
  const th = useChartTheme();
  const shapes = useShapes(chart.map);
  const [hover, setHover] = useState<{ id: string; x: number; y: number } | null>(null);
  const byId = useMemo(() => new Map(chart.areas.map((a) => [a.id, a])), [chart.areas]);
  const position = useMemo(() => scalePosition(chart), [chart]);
  const height = HEIGHT[chart.map];
  const path = useMemo(() => {
    if (!shapes) return null;
    const projection = chart.map === 'us-states' ? d3.geoAlbersUsa() : d3.geoNaturalEarth1();
    projection.fitSize([WIDTH, height], { type: 'FeatureCollection', features: shapes });
    return d3.geoPath(projection);
  }, [shapes, chart.map, height]);

  const fillFor = (id: string) => {
    const v = byId.get(id)?.value;
    return v === null || v === undefined || !Number.isFinite(v) ? th.grid : th.riskFill(position(v));
  };
  const hovered = hover ? byId.get(hover.id) : undefined;

  return (
    <div>
      <MapLegend chart={chart} th={th} position={position} />
      <div className="relative" onMouseLeave={() => setHover(null)}>
        <svg viewBox={`0 0 ${WIDTH} ${height}`} className="mx-auto h-auto max-h-[calc(100dvh-20rem)] w-full" role="img" aria-label="Mapa">
          {path &&
            shapes?.map((s) => {
              const id = shapeId(s);
              return (
                <path
                  key={id}
                  d={path(s) ?? undefined}
                  fill={fillFor(id)}
                  stroke={hover?.id === id ? th.slots.ink : th.surface}
                  strokeWidth={hover?.id === id ? 1.5 : 0.6}
                  onMouseMove={(e) => {
                    const box = (e.currentTarget.ownerSVGElement as SVGSVGElement).getBoundingClientRect();
                    setHover({ id, x: e.clientX - box.left, y: e.clientY - box.top });
                  }}
                />
              );
            })}
        </svg>
        {hover && (
          <div
            className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-[calc(100%+10px)] whitespace-nowrap rounded-md border border-border bg-popover px-2.5 py-1.5 text-xs shadow-lg"
            style={{ left: hover.x, top: hover.y }}
          >
            <div className="font-medium">{hovered?.label ?? shapes?.find((s) => shapeId(s) === hover.id)?.properties?.name ?? '—'}</div>
            <div className="tabular-nums">{hovered ? legendLabel(chart, hovered.value) : 'Sem dados'}</div>
          </div>
        )}
      </div>
      <MapTable chart={chart} />
    </div>
  );
}

function legendLabel(chart: MapSpec, v: number | null) {
  const named = chart.legend?.find((l) => l.value === v);
  return named ? named.label : formatValue(v, chart.format);
}

function MapLegend({ chart, th, position }: { chart: MapSpec; th: ChartTheme; position: (v: number) => number }) {
  if (chart.legend) {
    return (
      <div className="mb-2 flex flex-wrap gap-3">
        {chart.legend.map((l) => (
          <span key={l.label} className="flex items-center gap-1.5 text-xs text-foreground/80">
            <span className="h-2.5 w-3 rounded-sm" style={{ background: th.riskFill(position(l.value)) }} />
            {l.label}
          </span>
        ))}
      </div>
    );
  }
  const values = chart.areas.map((a) => a.value).filter((v): v is number => v !== null && Number.isFinite(v));
  const lo = d3.quantile(values, 0.05) ?? 0;
  const hi = d3.quantile(values, 0.95) ?? 1;
  const midAt = chart.mid === undefined ? -1 : (chart.mid - lo) / (hi - lo || 1);
  // The midpoint label only when it is clear of both ends (labels would overlap otherwise).
  const ticks = midAt > 0.12 && midAt < 0.88 ? [lo, chart.mid as number, hi] : [lo, hi];
  const tickLabels = formatTicks(ticks, chart.format);
  const stops = d3.range(0, 1.001, 0.1).map((t) => th.riskFill(position(lo + (hi - lo) * t)));
  const at = (v: number) => `${((v - lo) / (hi - lo || 1)) * 100}%`;
  return (
    <div className="mb-2 w-72 text-[10.5px] text-muted-foreground">
      <div className="h-2.5 rounded-sm" style={{ background: `linear-gradient(to right, ${stops.join(',')})` }} />
      <div className="relative mt-0.5 h-3.5 tabular-nums">
        {ticks.map((t, i) => (
          <span key={i} className={`absolute ${i === 0 ? '' : i === ticks.length - 1 ? '-translate-x-full' : '-translate-x-1/2'}`} style={{ left: at(t) }}>
            {tickLabels[i]}
          </span>
        ))}
      </div>
    </div>
  );
}

/** The same values as a sorted list, for reading exact numbers. */
function MapTable({ chart }: { chart: MapSpec }) {
  const rows = chart.areas.filter((a) => a.value !== null && Number.isFinite(a.value)).sort((a, b) => (b.value as number) - (a.value as number));
  return (
    <details className="mt-3 text-xs">
      <summary className="cursor-pointer text-muted-foreground hover:text-foreground">Ver tabela ({rows.length})</summary>
      <div className="mt-2 gap-x-8 sm:columns-2 lg:columns-3">
        {rows.map((a) => (
          <div key={a.id} className="flex break-inside-avoid justify-between gap-3 border-b border-border/50 py-0.5">
            <span className="truncate">{a.label}</span>
            <span className="tabular-nums">{legendLabel(chart, a.value)}</span>
          </div>
        ))}
      </div>
    </details>
  );
}
