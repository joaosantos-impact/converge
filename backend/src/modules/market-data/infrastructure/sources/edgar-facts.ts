/**
 * Pure helpers over SEC EDGAR "companyfacts" (XBRL facts from 10-K and 10-Q
 * filings): pick one value per period, undo stock splits, and turn quarterly
 * and annual flows into trailing-twelve-month (TTM) values.
 */
import { isoToDay } from '../../domain/days';
import type { Point } from '../../domain/series';
import type { Split } from './yahoo.connector';

interface RawFact {
  start?: string;
  end: string;
  val: number;
  filed: string;
  form: string;
}

export interface CompanyFacts {
  facts?: Record<string, Record<string, { units?: Record<string, RawFact[]> }>>;
}

/** One reported value; `rank` is the position of its concept in the preference list. */
export interface Fact {
  start?: number;
  end: number;
  val: number;
  filed: number;
  rank: number;
}

const PERIODIC_FORM = /^10-[KQ]/;

/** Facts of the first concepts that exist, from 10-K and 10-Q filings (amendments included). */
export function readFacts(body: CompanyFacts, taxonomy: string, concepts: string[], unit: string): Fact[] {
  return concepts.flatMap((concept, rank) =>
    (body.facts?.[taxonomy]?.[concept]?.units?.[unit] ?? [])
      .filter((f) => PERIODIC_FORM.test(f.form) && Number.isFinite(f.val))
      .map((f) => ({ start: f.start ? isoToDay(f.start) : undefined, end: isoToDay(f.end), val: f.val, filed: isoToDay(f.filed), rank })),
  );
}

/**
 * Filings restate earlier periods after a split, so a value only needs the
 * splits that happened after it was filed: share counts are multiplied by
 * them and per-share amounts divided, to match split-adjusted prices.
 */
export function adjustForSplits(facts: Fact[], splits: Split[], kind: 'shares' | 'perShare'): Fact[] {
  return facts.map((f) => {
    const k = splits.filter((s) => s.day > f.filed).reduce((acc, s) => acc * s.ratio, 1);
    return { ...f, val: kind === 'shares' ? f.val * k : f.val / k };
  });
}

/** Per key, the fact of the preferred concept, and of that the latest filing (restatements win). */
function best(facts: Fact[], key: (f: Fact) => string): Map<string, Fact> {
  const out = new Map<string, Fact>();
  for (const f of facts) {
    const k = key(f);
    const b = out.get(k);
    if (!b || f.rank < b.rank || (f.rank === b.rank && f.filed > b.filed)) out.set(k, f);
  }
  return out;
}

const byEnd = (a: Fact, b: Fact) => a.end - b.end;
const span = (f: Fact) => f.end - (f.start ?? f.end);
const isQuarter = (f: Fact) => f.start !== undefined && span(f) >= 80 && span(f) <= 100;
const isYear = (f: Fact) => f.start !== undefined && span(f) >= 350 && span(f) <= 380;

/** Balance-sheet style values: one point per period end. */
export function instantPoints(facts: Fact[]): Point[] {
  const picked = [...best(facts.filter((f) => f.start === undefined), (f) => String(f.end)).values()].sort(byEnd);
  return picked.map((f) => [f.end, f.val]);
}

/** A fiscal year's fourth quarter, when the 10-K only gave the year: the year minus its first three quarters. */
function deriveQ4(year: Fact, quarters: Map<number, Fact>): Fact | null {
  if ([...quarters.keys()].some((end) => Math.abs(end - year.end) <= 7)) return null;
  const inside = [...quarters.values()].filter((q) => (q.start as number) >= (year.start as number) - 7 && q.end < year.end);
  if (inside.length !== 3) return null;
  const lastEnd = Math.max(...inside.map((q) => q.end));
  return { start: lastEnd + 1, end: year.end, val: year.val - inside.reduce((s, q) => s + q.val, 0), filed: year.filed, rank: year.rank };
}

/** Quarterly values (one per quarter end), with missing fourth quarters derived from the year. */
export function quarterValues(facts: Fact[]): Fact[] {
  const quarters = new Map([...best(facts.filter(isQuarter), (f) => String(f.end)).values()].map((q) => [q.end, q]));
  for (const year of best(facts.filter(isYear), (f) => String(f.end)).values()) {
    const q4 = deriveQ4(year, quarters);
    if (q4) quarters.set(q4.end, q4);
  }
  return [...quarters.values()].sort(byEnd);
}

/** Sum of the four quarters ending at `i`, if they follow each other without gaps. */
function trailingFour(quarters: Fact[], i: number): number | null {
  if (i < 3) return null;
  const four = quarters.slice(i - 3, i + 1);
  const contiguous = four.every((q, k) => k === 0 || Math.abs((q.start as number) - four[k - 1].end) <= 10);
  return contiguous ? four.reduce((s, q) => s + q.val, 0) : null;
}

/** Flows (revenue, earnings, EPS, dividends) as trailing-twelve-month values; reported fiscal years win at their own end. */
export function ttmPoints(facts: Fact[]): Point[] {
  const out = new Map<number, number>();
  for (const y of best(facts.filter(isYear), (f) => String(f.end)).values()) out.set(y.end, y.val);
  const quarters = quarterValues(facts);
  quarters.forEach((q, i) => {
    const sum = trailingFour(quarters, i);
    if (sum !== null && ![...out.keys()].some((end) => Math.abs(end - q.end) <= 7)) out.set(q.end, sum);
  });
  return [...out].sort((a, b) => a[0] - b[0]);
}

/** Pointwise combination of two point lists on the days both have. */
export function combinePoints(a: Point[], b: Point[], fn: (x: number, y: number) => number): Point[] {
  const bm = new Map(b);
  return a.filter(([d]) => bm.has(d)).map(([d, x]) => [d, fn(x, bm.get(d) as number)]);
}

/** `primary`, preceded by the `fallback` points from before its first day (for tags a filer only adopted later). */
export function withEarlierFallback(primary: Point[], fallback: Point[]): Point[] {
  const first = primary[0]?.[0] ?? Infinity;
  return [...fallback.filter(([d]) => d < first - 7), ...primary];
}
