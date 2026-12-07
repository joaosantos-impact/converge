/** The 50 US states and DC: postal code (FRED prefix), FIPS code (map ids) and name. */
export interface UsState {
  code: string;
  fips: string;
  name: string;
}

const RAW =
  'AL01Alabama AK02Alaska AZ04Arizona AR05Arkansas CA06California CO08Colorado CT09Connecticut DE10Delaware ' +
  'DC11District_of_Columbia FL12Florida GA13Georgia HI15Hawaii ID16Idaho IL17Illinois IN18Indiana IA19Iowa ' +
  'KS20Kansas KY21Kentucky LA22Louisiana ME23Maine MD24Maryland MA25Massachusetts MI26Michigan MN27Minnesota ' +
  'MS28Mississippi MO29Missouri MT30Montana NE31Nebraska NV32Nevada NH33New_Hampshire NJ34New_Jersey ' +
  'NM35New_Mexico NY36New_York NC37North_Carolina ND38North_Dakota OH39Ohio OK40Oklahoma OR41Oregon ' +
  'PA42Pennsylvania RI44Rhode_Island SC45South_Carolina SD46South_Dakota TN47Tennessee TX48Texas UT49Utah ' +
  'VT50Vermont VA51Virginia WA53Washington WV54West_Virginia WI55Wisconsin WY56Wyoming';

export const US_STATES: UsState[] = RAW.split(' ').map((s) => ({ code: s.slice(0, 2), fips: s.slice(2, 4), name: s.slice(4).replace(/_/g, ' ') }));

/** FRED series per state, by suffix: unemployment rate, initial claims, continued claims, resident population. */
export const STATE_SERIES = {
  UR: 'Unemployment rate|%',
  ICLAIMS: 'Initial claims|claims',
  CCLAIMS: 'Continued claims|claims',
  POP: 'Resident population|thousands',
} as const;

export type StateSeries = keyof typeof STATE_SERIES;

export const stateSeriesId = (state: string, kind: StateSeries) => `fred.${state}${kind}`;
