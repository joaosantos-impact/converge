import { ema, sma, TS } from './time-series';

/** Wilder's RSI. */
export function rsi(s: TS, n = 14): TS {
  const out = new Array<number>(s.v.length).fill(NaN);
  let gain = 0;
  let loss = 0;
  for (let i = 1; i < s.v.length; i++) {
    const ch = s.v[i] - s.v[i - 1];
    const g = Math.max(ch, 0);
    const l = Math.max(-ch, 0);
    if (i <= n) {
      gain += g;
      loss += l;
      if (i === n) {
        gain /= n;
        loss /= n;
        out[i] = loss === 0 ? 100 : 100 - 100 / (1 + gain / loss);
      }
      continue;
    }
    gain = (gain * (n - 1) + g) / n;
    loss = (loss * (n - 1) + l) / n;
    out[i] = loss === 0 ? 100 : 100 - 100 / (1 + gain / loss);
  }
  return { t: s.t, v: out };
}

export function macd(s: TS, fast = 12, slow = 26, signal = 9) {
  const f = ema(s, fast);
  const sl = ema(s, slow);
  const line: TS = { t: s.t, v: f.v.map((x, i) => x - sl.v[i]) };
  const firstValid = line.v.findIndex(Number.isFinite);
  const sig = ema({ t: line.t.slice(firstValid), v: line.v.slice(firstValid) }, signal);
  const sigFull: TS = { t: s.t, v: [...new Array(Math.max(0, firstValid)).fill(NaN), ...sig.v] };
  const hist: TS = { t: s.t, v: line.v.map((x, i) => x - sigFull.v[i]) };
  return { line, signal: sigFull, hist };
}

export function bollinger(s: TS, n = 20, k = 2) {
  const mid = sma(s, n);
  const out = { mid, upper: { t: s.t, v: [] as number[] }, lower: { t: s.t, v: [] as number[] } };
  for (let i = 0; i < s.v.length; i++) {
    if (i < n - 1) {
      out.upper.v.push(NaN);
      out.lower.v.push(NaN);
      continue;
    }
    let sq = 0;
    for (let j = i - n + 1; j <= i; j++) sq += (s.v[j] - mid.v[i]) ** 2;
    const sd = Math.sqrt(sq / n);
    out.upper.v.push(mid.v[i] + k * sd);
    out.lower.v.push(mid.v[i] - k * sd);
  }
  return out;
}

/** Days where `a` crosses above (+1) or below (-1) `b`. */
export function crossings(t: number[], a: number[], b: number[]): { t: number; dir: 1 | -1 }[] {
  const out: { t: number; dir: 1 | -1 }[] = [];
  for (let i = 1; i < t.length; i++) {
    const p = a[i - 1] - b[i - 1];
    const c = a[i] - b[i];
    if (!Number.isFinite(p) || !Number.isFinite(c)) continue;
    if (p <= 0 && c > 0) out.push({ t: t[i], dir: 1 });
    else if (p >= 0 && c < 0) out.push({ t: t[i], dir: -1 });
  }
  return out;
}
