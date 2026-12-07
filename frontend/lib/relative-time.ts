const RTF = new Intl.RelativeTimeFormat('pt-PT', { numeric: 'auto' });
const UNITS: [Intl.RelativeTimeFormatUnit, number][] = [
  ['year', 365 * 86400],
  ['month', 30 * 86400],
  ['week', 7 * 86400],
  ['day', 86400],
  ['hour', 3600],
  ['minute', 60],
];

/** "há 5 minutos", "ontem", "há 3 semanas". Under a minute: "agora mesmo". */
export function timeAgo(date: string | Date, now = Date.now()): string {
  const seconds = (now - new Date(date).getTime()) / 1000;
  const [unit, size] = UNITS.find(([, s]) => seconds >= s) ?? [];
  return unit && size ? RTF.format(-Math.floor(seconds / size), unit) : 'agora mesmo';
}
