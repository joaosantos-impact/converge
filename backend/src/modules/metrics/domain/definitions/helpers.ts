import { align, clean, TS } from '../math/time-series';
import type { ColorRole, Line } from '../chart-spec';

export function line(label: string, s: TS, opts: Partial<Omit<Line, 'label' | 'x' | 'y'>> = {}): Line {
  const c = clean(s);
  return { label, x: c.t, y: c.v, style: 'line', ...opts };
}

export function area(label: string, s: TS, color: ColorRole = 's1'): Line {
  return line(label, s, { style: 'area', color });
}

/** Bars; without a color they are painted by sign (blue positive, red negative). */
export function bars(label: string, s: TS, color?: ColorRole): Line {
  return line(label, s, color ? { style: 'bars', color } : { style: 'bars' });
}

/** Band between two series (aligned on the same days). */
export function band(label: string, lower: TS, upper: TS, color: ColorRole = 'muted'): Line {
  const x: number[] = [];
  const y: number[] = [];
  const y2: number[] = [];
  for (let i = 0; i < lower.t.length; i++) {
    if (Number.isFinite(lower.v[i]) && Number.isFinite(upper.v[i])) {
      x.push(lower.t[i]);
      y.push(lower.v[i]);
      y2.push(upper.v[i]);
    }
  }
  return { label, x, y, y2, style: 'band', color };
}

/** Line painted by a 0–1 value (risk scale), joined on common days; `scale` names the two ends in the legend. */
export function riskColoredPrice(label: string, price: TS, risk: TS, scale?: [string, string]): Line {
  const j = align(price, risk);
  const x: number[] = [];
  const y: number[] = [];
  const c: number[] = [];
  for (let i = 0; i < j.t.length; i++) {
    if (Number.isFinite(j.a[i]) && Number.isFinite(j.b[i])) {
      x.push(j.t[i]);
      y.push(j.a[i]);
      c.push(Math.min(1, Math.max(0, j.b[i])));
    }
  }
  return { label, x, y, style: 'line', colorBy: c, width: 2, ...(scale && { scale }) };
}

export const STABLECOINS = new Set(['usdt', 'usdc', 'dai', 'busd', 'tusd', 'usde', 'fdusd', 'pyusd', 'usdd']);

/** Stocks, indices and commodities with daily Yahoo closes (`yahoo.{id}.close`), in menu order. */
export const TRADFI_ASSETS: { id: string; label: string }[] = [
  { id: 'gspc', label: 'S&P 500' },
  { id: 'ndx', label: 'Nasdaq 100' },
  { id: 'ixic', label: 'Nasdaq Composite' },
  { id: 'dji', label: 'Dow Jones' },
  { id: 'rut', label: 'Russell 2000' },
  { id: 'gold', label: 'Ouro' },
  { id: 'silver', label: 'Prata' },
  { id: 'platinum', label: 'Platina' },
  { id: 'copper', label: 'Cobre' },
  { id: 'oil', label: 'Petróleo WTI' },
  { id: 'tlt', label: 'Obrigações do Tesouro 20+ anos (TLT)' },
  { id: 'dxy', label: 'Índice do dólar (DXY)' },
  { id: 'aapl', label: 'Apple' },
  { id: 'msft', label: 'Microsoft' },
  { id: 'nvda', label: 'NVIDIA' },
  { id: 'amzn', label: 'Amazon' },
  { id: 'googl', label: 'Alphabet' },
  { id: 'meta', label: 'Meta' },
  { id: 'tsla', label: 'Tesla' },
  { id: 'brkb', label: 'Berkshire Hathaway' },
  { id: 'jpm', label: 'JPMorgan' },
  { id: 'mstr', label: 'Strategy (MSTR)' },
  { id: 'coin', label: 'Coinbase' },
];

export const TRADFI_LABEL = new Map(TRADFI_ASSETS.map((a) => [a.id, a.label]));

const PT_MONTHS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

/** "mar 2020" for a day number. */
export function monthLabel(day: number): string {
  const d = new Date(day * 864e5);
  return `${PT_MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

export const yearOf = (day: number) => new Date(day * 864e5).getUTCFullYear();
