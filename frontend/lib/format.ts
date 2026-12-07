/** Locale of the portfolio's money and quantities ("64.400,00 €", "1.500"). Fixed, so server and browser render the same. */
export const MONEY_LOCALE = 'de-DE';

/** Two decimals from 1 up; below 1, four significant digits (0,736 · 0,000011) instead of 8 decimals or scientific notation. */
export function priceDigits(abs: number): Intl.NumberFormatOptions {
  return abs >= 1 || abs === 0 ? { minimumFractionDigits: 2, maximumFractionDigits: 2 } : { maximumSignificantDigits: 4 };
}

/** Coin amounts: up to 6 decimals for small holdings, 2 from a thousand units up. */
export function formatQuantity(n: number): string {
  return new Intl.NumberFormat(MONEY_LOCALE, { maximumFractionDigits: Math.abs(n) >= 1000 ? 2 : 6 }).format(n);
}

/** Axis labels don't need cents: "60.000,00 €" → "60.000 €", "$1,500.00" → "$1,500" (other decimals are kept). */
export function withoutZeroCents(label: string): string {
  return label.replace(/([.,])00(?!\d)/, '');
}

/** Percent in Portuguese style ("16,0 %" is pt-PT typography, but the app writes "16,0%"); `signed` adds + / −. */
export function formatPercent(v: number, digits = 1, signed = false): string {
  const s = new Intl.NumberFormat(MONEY_LOCALE, { minimumFractionDigits: digits, maximumFractionDigits: digits }).format(Math.abs(v));
  const sign = signed ? (v > 0 ? '+' : v < 0 ? '−' : '') : v < 0 ? '−' : '';
  return `${sign}${s}%`;
}
