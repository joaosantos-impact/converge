/** Last 7 days of prices: green when the week ended up, red when down. */
export function Sparkline({ values, className = 'h-9 w-28' }: { values: number[]; className?: string }) {
  if (values.length < 2) return <span className={className} />;
  const lo = Math.min(...values);
  const hi = Math.max(...values);
  const span = hi - lo || 1;
  const W = 112;
  const H = 36;
  const d = values.map((v, i) => `${i === 0 ? 'M' : 'L'}${((i / (values.length - 1)) * W).toFixed(1)},${(2 + (1 - (v - lo) / span) * (H - 4)).toFixed(1)}`).join('');
  const up = values[values.length - 1] >= values[0];
  return (
    <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className={className} aria-hidden>
      <path d={d} fill="none" stroke={up ? 'var(--gain)' : 'var(--loss)'} strokeWidth={1.5} vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
    </svg>
  );
}
