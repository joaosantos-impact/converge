import { dayToYear } from './days';
import type { Point } from './series';

export interface Chunk {
  year: number;
  days: number[];
  values: number[];
}

/** Group normalized points by calendar year. */
export function splitByYear(points: Point[]): Map<number, Point[]> {
  const out = new Map<number, Point[]>();
  for (const p of points) {
    const y = dayToYear(p[0]);
    let arr = out.get(y);
    if (!arr) out.set(y, (arr = []));
    arr.push(p);
  }
  return out;
}

/**
 * Merge incoming points into an existing chunk. Incoming values win on the
 * same day (sources revise). Returns null when nothing changed, so the caller
 * can skip the write.
 */
export function mergeChunk(
  existing: { days: number[]; values: number[] } | null,
  incoming: Point[],
): { days: number[]; values: number[] } | null {
  const map = new Map<number, number>();
  if (existing) {
    for (let i = 0; i < existing.days.length; i++) map.set(existing.days[i], existing.values[i]);
  }
  let changed = !existing;
  for (const [d, v] of incoming) {
    const prev = map.get(d);
    if (prev === undefined || !sameValue(prev, v)) {
      map.set(d, v);
      changed = true;
    }
  }
  if (!changed) return null;
  const days = [...map.keys()].sort((a, b) => a - b);
  return { days, values: days.map((d) => map.get(d)!) };
}

function sameValue(a: number, b: number) {
  return a === b || Math.abs(a - b) <= 1e-12 * Math.max(1, Math.abs(a), Math.abs(b));
}

/** Concatenate year chunks (any order) into one ascending series, clipped to [from, to]. */
export function joinChunks(chunks: Chunk[], from?: number, to?: number): { t: number[]; v: number[] } {
  const sorted = [...chunks].sort((a, b) => a.year - b.year);
  const t: number[] = [];
  const v: number[] = [];
  for (const c of sorted) {
    for (let i = 0; i < c.days.length; i++) {
      const d = c.days[i];
      if (from !== undefined && d < from) continue;
      if (to !== undefined && d > to) continue;
      t.push(d);
      v.push(c.values[i]);
    }
  }
  return { t, v };
}
