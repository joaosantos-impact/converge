'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import * as d3 from 'd3';
import { feature } from 'topojson-client';
import type { Topology, GeometryCollection } from 'topojson-specification';
import type { Feature, Geometry, Polygon } from 'geojson';
import { ChevronLeft, ChevronRight, Pause, Play } from 'lucide-react';
import { formatTicks, formatValue, type MapChart as MapSpec } from '@/lib/metrics';
import { useChartTheme, type ChartTheme } from './chart-theme';

type Shape = Feature<Geometry, { name?: string }>;
type Area = MapSpec['areas'][number];

const WIDTH = 960;
const HEIGHT: Record<MapSpec['map'], number> = { 'us-states': 560, world: 500 };
/** Antarctica takes a lot of space and has no data. */
const HIDDEN = new Set(['010']);
/** Russia reaches the Pacific: fitting Europe around it would show all of Asia. */
const FIT_SKIP = new Set(['643']);
const ALL = '';
const PLAY_MS = 700;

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

/** The biggest polygon of a shape, so overseas islands (French Guiana, Hawaii) don't stretch a region's zoom. */
function mainland(s: Shape): Shape {
  if (s.geometry.type !== 'MultiPolygon') return s;
  const polygons: Polygon[] = s.geometry.coordinates.map((coordinates) => ({ type: 'Polygon', coordinates }));
  return { ...s, geometry: d3.greatest(polygons, (p) => d3.geoArea(p)) ?? polygons[0] };
}

const isNum = (v: number | null | undefined): v is number => v !== null && v !== undefined && Number.isFinite(v);

/** Every value the map can show (all dates), so colours mean the same in every year. */
function allValues(chart: MapSpec): number[] {
  return (chart.frames?.length ? chart.frames.flatMap((f) => f.values) : chart.areas.map((a) => a.value)).filter(isNum);
}

/** Maps a value to the 0–1 position on the blue ↔ gray ↔ red scale. */
function scalePosition(chart: MapSpec, values: number[]): (v: number) => number {
  const sign = chart.higherIsBetter ? -1 : 1;
  if (chart.mid !== undefined) {
    const mid = chart.mid;
    const devs = values.map((v) => Math.abs(v - mid)).sort((a, b) => a - b);
    // Pooled over every date the tails are wider, so a lower percentile keeps typical values visible.
    const cap = chart.legend ? 1 : devs[Math.floor(devs.length * (chart.frames?.length ? 0.8 : 0.9))] || 1;
    return (v) => 0.5 + (sign * Math.max(-1, Math.min(1, (v - mid) / cap))) / 2;
  }
  const [lo, hi] = valueRange(values);
  return (v) => 0.5 + (sign * Math.max(0, Math.min(1, (v - lo) / (hi - lo || 1)))) / 2;
}

const valueRange = (values: number[]): [number, number] => [d3.quantile(values, 0.05) ?? 0, d3.quantile(values, 0.95) ?? 1];

/** The date being shown: the chart's own unless the reader picked another one. */
function useFrame(chart: MapSpec) {
  const frames = chart.frames ?? [];
  const fallback = Math.max(0, frames.findIndex((f) => f.date === chart.date) === -1 ? frames.length - 1 : frames.findIndex((f) => f.date === chart.date));
  const [picked, setPicked] = useState<{ chart: MapSpec; index: number } | null>(null);
  const index = picked?.chart === chart ? picked.index : fallback;
  const frame = frames[index];
  const areas = useMemo<Area[]>(() => (frame ? chart.areas.map((a, i) => ({ ...a, value: frame.values[i] ?? null })) : chart.areas), [chart.areas, frame]);
  return { frames, index, frame, areas, setIndex: (i: number) => setPicked({ chart, index: Math.max(0, Math.min(frames.length - 1, i)) }) };
}

export function MapChart({ chart }: { chart: MapSpec }) {
  const th = useChartTheme();
  const shapes = useShapes(chart.map);
  const { frames, index, frame, areas, setIndex } = useFrame(chart);
  const regions = useMemo(() => [...new Set(chart.areas.map((a) => a.group).filter((g): g is string => !!g))].sort((a, b) => a.localeCompare(b, 'pt')), [chart.areas]);
  const [pickedRegion, setRegion] = useState(ALL);
  const region = regions.includes(pickedRegion) ? pickedRegion : ALL;
  const [hover, setHover] = useState<{ id: string; x: number; y: number } | null>(null);
  const byId = useMemo(() => new Map(areas.map((a) => [a.id, a])), [areas]);
  const values = useMemo(() => allValues(chart), [chart]);
  const position = useMemo(() => scalePosition(chart, values), [chart, values]);
  const height = HEIGHT[chart.map];
  const inRegion = (id: string) => region === ALL || byId.get(id)?.group === region;

  const path = useMemo(() => {
    if (!shapes) return null;
    const projection = chart.map === 'us-states' ? d3.geoAlbersUsa() : d3.geoNaturalEarth1();
    const groupOf = new Map(chart.areas.map((a) => [a.id, a.group]));
    const focus = region === ALL ? shapes : shapes.filter((s) => groupOf.get(shapeId(s)) === region && !FIT_SKIP.has(shapeId(s))).map(mainland);
    projection.fitExtent([[8, 8], [WIDTH - 8, height - 8]], { type: 'FeatureCollection', features: focus.length ? focus : shapes });
    return d3.geoPath(projection);
  }, [shapes, chart.map, chart.areas, height, region]);

  // On opening, the areas appear in a sweep from west to east.
  const delays = useMemo(() => new Map((path ? shapes ?? [] : []).map((s) => [shapeId(s), `${Math.round((Math.max(0, path!.centroid(s)[0] || 0) / WIDTH) * 600)}ms`])), [path, shapes]);

  const fillFor = (id: string) => {
    const v = byId.get(id)?.value;
    return isNum(v) ? th.riskFill(position(v)) : th.grid;
  };
  const hovered = hover ? byId.get(hover.id) : undefined;

  return (
    <div>
      <div className="mb-2 flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
        <MapLegend chart={chart} values={values} th={th} position={position} />
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          {frames.length > 1 && <DatePicker frames={frames} index={index} onChange={setIndex} />}
          {regions.length > 1 && (
            <select value={region} onChange={(e) => setRegion(e.target.value)} aria-label="Região" className="h-8 rounded-sm border border-input bg-background px-2 text-sm text-foreground">
              <option value={ALL}>{chart.map === 'world' ? 'Mundo inteiro' : 'Todos os estados'}</option>
              {regions.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
          )}
        </div>
      </div>
      <div className="relative overflow-hidden" onMouseLeave={() => setHover(null)}>
        <svg viewBox={`0 0 ${WIDTH} ${height}`} className="mx-auto h-auto max-h-[calc(100dvh-20rem)] w-full" role="img" aria-label={`Mapa${frame ? `, ${frame.label}` : ''}${region ? `, ${region}` : ''}`}>
          {path &&
            shapes?.map((s) => {
              const id = shapeId(s);
              const on = hover?.id === id;
              return (
                <path
                  key={id}
                  className="chart-pop"
                  style={{ animationDelay: delays.get(id), transition: 'fill 300ms ease-out' }}
                  d={path(s) ?? undefined}
                  fill={fillFor(id)}
                  opacity={inRegion(id) ? 1 : 0.25}
                  stroke={on ? th.slots.ink : th.surface}
                  strokeWidth={on ? 1.5 : 0.6}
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
            <div className="tabular-nums">
              {hovered && isNum(hovered.value) ? legendLabel(chart, hovered.value) : 'Sem dados'}
              {frame && <span className="text-muted-foreground"> · {frame.label}</span>}
            </div>
          </div>
        )}
      </div>
      <MapTable chart={chart} areas={areas.filter((a) => region === ALL || a.group === region)} label={[frame?.label, region].filter(Boolean).join(' · ')} />
    </div>
  );
}

/** Step through the dates, drag the slider, or play them in order. */
function DatePicker({ frames, index, onChange }: { frames: NonNullable<MapSpec['frames']>; index: number; onChange: (i: number) => void }) {
  const timer = useRef<number | undefined>(undefined);
  const [playing, setPlaying] = useState(false);
  const last = frames.length - 1;
  useEffect(() => () => window.clearInterval(timer.current), []);

  const stop = () => {
    window.clearInterval(timer.current);
    setPlaying(false);
  };
  const play = () => {
    let i = index >= last ? 0 : index;
    onChange(i);
    setPlaying(true);
    timer.current = window.setInterval(() => {
      i += 1;
      onChange(i);
      if (i >= last) stop();
    }, PLAY_MS);
  };
  const go = (i: number) => {
    stop();
    onChange(i);
  };
  const btn = 'grid size-7 place-items-center rounded-sm text-muted-foreground transition-colors hover:bg-accent hover:text-foreground disabled:pointer-events-none disabled:opacity-40';

  return (
    <div className="flex items-center gap-1">
      <button type="button" className={btn} onClick={playing ? stop : play} aria-label={playing ? 'Pausar' : 'Reproduzir os anos por ordem'}>
        {playing ? <Pause className="size-3.5" /> : <Play className="size-3.5" />}
      </button>
      <button type="button" className={btn} onClick={() => go(index - 1)} disabled={index <= 0} aria-label="Data anterior">
        <ChevronLeft className="size-4" />
      </button>
      <input
        type="range"
        min={0}
        max={last}
        value={index}
        onChange={(e) => go(Number(e.target.value))}
        aria-label="Data"
        aria-valuetext={frames[index]?.label}
        className="h-1 w-36 cursor-pointer accent-foreground sm:w-48"
      />
      <button type="button" className={btn} onClick={() => go(index + 1)} disabled={index >= last} aria-label="Data seguinte">
        <ChevronRight className="size-4" />
      </button>
      <span className="min-w-[4.5rem] text-sm font-medium tabular-nums">{frames[index]?.label}</span>
    </div>
  );
}

function legendLabel(chart: MapSpec, v: number | null) {
  const named = chart.legend?.find((l) => l.value === v);
  return named ? named.label : formatValue(v, chart.format);
}

function MapLegend({ chart, values, th, position }: { chart: MapSpec; values: number[]; th: ChartTheme; position: (v: number) => number }) {
  if (chart.legend) {
    return (
      <div className="flex flex-wrap gap-3">
        {chart.legend.map((l) => (
          <span key={l.label} className="flex items-center gap-1.5 text-xs text-foreground/80">
            <span className="h-2.5 w-3 rounded-sm" style={{ background: th.riskFill(position(l.value)) }} />
            {l.label}
          </span>
        ))}
      </div>
    );
  }
  const [lo, hi] = valueRange(values);
  const midAt = chart.mid === undefined ? -1 : (chart.mid - lo) / (hi - lo || 1);
  // The midpoint label only when it is clear of both ends (labels would overlap otherwise).
  const ticks = midAt > 0.12 && midAt < 0.88 ? [lo, chart.mid as number, hi] : [lo, hi];
  const tickLabels = formatTicks(ticks, chart.format);
  const stops = d3.range(0, 1.001, 0.1).map((t) => th.riskFill(position(lo + (hi - lo) * t)));
  const at = (v: number) => `${((v - lo) / (hi - lo || 1)) * 100}%`;
  return (
    <div className="w-72 text-[10.5px] text-muted-foreground">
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
function MapTable({ chart, areas, label }: { chart: MapSpec; areas: Area[]; label: string }) {
  const rows = areas.filter((a) => isNum(a.value)).sort((a, b) => (b.value as number) - (a.value as number));
  return (
    <details className="mt-3 text-xs">
      <summary className="cursor-pointer text-muted-foreground hover:text-foreground">
        Ver tabela ({rows.length}){label && ` · ${label}`}
      </summary>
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
