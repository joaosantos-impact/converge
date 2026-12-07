import type { TS } from './math/time-series';
import { roundSig } from './chart-compaction';

/** FRED: US dollars per euro, daily since 1999. */
export const USD_PER_EUR_SERIES = 'fred.DEXUSEU';

/** One rate per week (the last one): plenty to convert charts, a fifth of the size. */
export function weeklyRates(s: TS): TS {
  const out: TS = { t: [], v: [] };
  s.t.forEach((t, i) => {
    if (!Number.isFinite(s.v[i])) return;
    const sameWeek = out.t.length > 0 && Math.floor(out.t[out.t.length - 1] / 7) === Math.floor(t / 7);
    if (sameWeek) {
      out.t.pop();
      out.v.pop();
    }
    out.t.push(t);
    out.v.push(roundSig(s.v[i], 5) as number);
  });
  return out;
}
