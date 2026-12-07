/**
 * US political regimes since 1869: the president's party and which party
 * held each chamber of Congress. Static tables (public record).
 */
import { isoToDay } from '../../market-data/domain/days';
import { dayOf, yearOfDay } from './math/calendar';
import { lowerBound } from './math/time-series';

export type Party = 'D' | 'R';

export interface Presidency {
  name: string;
  party: Party;
  start: number;
}

const P = (name: string, party: Party, iso: string): Presidency => ({ name, party, start: isoToDay(iso) });

export const PRESIDENCIES: Presidency[] = [
  P('Grant', 'R', '1869-03-04'), P('Hayes', 'R', '1877-03-04'), P('Garfield', 'R', '1881-03-04'), P('Arthur', 'R', '1881-09-19'),
  P('Cleveland', 'D', '1885-03-04'), P('B. Harrison', 'R', '1889-03-04'), P('Cleveland', 'D', '1893-03-04'), P('McKinley', 'R', '1897-03-04'),
  P('T. Roosevelt', 'R', '1901-09-14'), P('Taft', 'R', '1909-03-04'), P('Wilson', 'D', '1913-03-04'), P('Harding', 'R', '1921-03-04'),
  P('Coolidge', 'R', '1923-08-02'), P('Hoover', 'R', '1929-03-04'), P('F. D. Roosevelt', 'D', '1933-03-04'), P('Truman', 'D', '1945-04-12'),
  P('Eisenhower', 'R', '1953-01-20'), P('Kennedy', 'D', '1961-01-20'), P('Johnson', 'D', '1963-11-22'), P('Nixon', 'R', '1969-01-20'),
  P('Ford', 'R', '1974-08-09'), P('Carter', 'D', '1977-01-20'), P('Reagan', 'R', '1981-01-20'), P('G. H. W. Bush', 'R', '1989-01-20'),
  P('Clinton', 'D', '1993-01-20'), P('G. W. Bush', 'R', '2001-01-20'), P('Obama', 'D', '2009-01-20'), P('Trump', 'R', '2017-01-20'),
  P('Biden', 'D', '2021-01-20'), P('Trump', 'R', '2025-01-20'),
];

/**
 * Majority party of [House, Senate] for each Congress, from the 42nd (1871).
 * Control at the start of each Congress; the 107th Senate (2001), which
 * changed hands twice, is counted as Democratic (it was for most of it).
 */
const CONGRESS_CONTROL = (
  'RR RR DR DR DD RR DR DR DR RR DR DD RR RR RR RR RR RR RR RR DR DD DD DD RR RR RR RR RR RR DR ' + // 1871–1931
  'DD DD DD DD DD DD DD RR DD DD RR DD DD DD DD DD DD DD DD DD DD DD DD DD DR DR DR DD DD DD ' + // 1933–1991
  'DD RR RR RR RD RR RR DD DD RD RD RR RR DR DD RD RR'
).split(' ').map((s) => s as `${Party}${Party}`);

const FIRST_CONGRESS_YEAR = 1871;

export interface Regime {
  president: Party;
  house: Party;
  senate: Party;
}

/** Day a Congress starting in `year` (odd) took office: March 4 until 1933, January 3 after. */
const congressStart = (year: number) => (year <= 1933 ? dayOf(year, 2, 4) : dayOf(year, 0, 3));

export function presidentAt(day: number): Presidency | null {
  const i = lowerBound(PRESIDENCIES.map((p) => p.start), day + 1) - 1;
  return i >= 0 ? PRESIDENCIES[i] : null;
}

export function regimeAt(day: number): Regime | null {
  const president = presidentAt(day);
  let year = yearOfDay(day);
  if (year % 2 === 0) year -= 1;
  if (day < congressStart(year)) year -= 2;
  const control = CONGRESS_CONTROL[(year - FIRST_CONGRESS_YEAR) / 2];
  if (!president || !control) return null;
  return { president: president.party, house: control[0] as Party, senate: control[1] as Party };
}

export interface CongressTerm {
  start: number;
  house: Party;
  senate: Party;
}

/** Every Congress since 1871 with the day it took office and its majorities. */
export function congressTerms(): CongressTerm[] {
  return CONGRESS_CONTROL.map((c, i) => ({ start: congressStart(FIRST_CONGRESS_YEAR + 2 * i), house: c[0] as Party, senate: c[1] as Party }));
}

/** The party holding at least two of the three: presidency, House and Senate. */
export const broadControl = (r: Regime): Party => ([r.president, r.house, r.senate].filter((p) => p === 'D').length >= 2 ? 'D' : 'R');

/** Regime in force for most of a calendar year (its state on July 1). */
export const regimeOfYear = (year: number) => regimeAt(dayOf(year, 6, 1));

export type RegimeGroup = 'D' | 'R' | 'D-unified' | 'D-divided' | 'R-unified' | 'R-divided';

export const REGIME_LABEL: Record<RegimeGroup, string> = {
  D: 'Presidente democrata',
  R: 'Presidente republicano',
  'D-unified': 'Democrata, Congresso democrata',
  'D-divided': 'Democrata, Congresso dividido ou republicano',
  'R-unified': 'Republicano, Congresso republicano',
  'R-divided': 'Republicano, Congresso dividido ou democrata',
};

/** 0 = Democrat, 1 = Republican, in between for divided government (for the blue↔red scale). */
export const REGIME_TONE: Record<RegimeGroup, number> = { D: 0.05, R: 0.95, 'D-unified': 0, 'D-divided': 0.3, 'R-unified': 1, 'R-divided': 0.7 };

/** The groups a regime belongs to: its president's party, and unified or divided government. */
export function regimeGroups(r: Regime): RegimeGroup[] {
  const unified = r.house === r.president && r.senate === r.president;
  return [r.president, `${r.president}-${unified ? 'unified' : 'divided'}`];
}

/** Year of the presidential term (1 = inauguration year, 4 = election year). */
export const termYear = (year: number) => ((((year - 1) % 4) + 4) % 4) + 1;

/** Day the 4-year term containing `day` began (inauguration in the year after the election). */
export function termStart(day: number): number {
  const year = yearOfDay(day);
  let first = year - ((((year - 1) % 4) + 4) % 4);
  const start = (y: number) => (y < 1937 ? dayOf(y, 2, 4) : dayOf(y, 0, 20));
  if (day < start(first)) first -= 4;
  return start(first);
}
