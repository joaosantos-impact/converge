/** Whether prices are streaming; when the stream is down they still refresh every minute. */
export function LiveBadge({ live }: { live: boolean }) {
  return (
    <span className="flex shrink-0 items-center gap-1.5 text-xs text-muted-foreground" title={live ? 'Preços ao vivo da Binance' : 'A ligar aos preços ao vivo; entretanto atualizam a cada minuto'}>
      <span className={`size-1.5 rounded-full ${live ? 'animate-pulse bg-gain' : 'bg-muted-foreground/50'}`} aria-hidden />
      {live ? 'Ao vivo' : 'A ligar…'}
    </span>
  );
}
